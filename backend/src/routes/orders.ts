import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { AppError } from "../middleware/errorHandler.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { imageUpload, saveValidatedImage } from "../utils/imageUpload.js";

const router = Router();
const statuses = ["PENDING", "MEASUREMENT", "CUTTING", "STITCHING", "QUALITY_CHECK", "READY", "DELIVERED", "CANCELLED"] as const;
const garmentTypes = ["THOBE", "SHIRT", "TROUSER", "SUIT", "OTHER"] as const;
const idSchema = z.string().trim().min(1).max(100);

const orderSchema = z.object({
  customerId: idSchema,
  shopId: idSchema.nullable().optional(),
  garment: z.string().trim().min(2).max(80),
  description: z.string().trim().max(250).nullable().optional(),
  quantity: z.number().int().min(1).max(100000).default(1),
  totalAmountFils: z.number().int().min(0).max(100000000).default(0),
  paidAmountFils: z.number().int().min(0).max(100000000).default(0),
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER", "OTHER"]).default("CASH"),
  orderDate: z.string().datetime().optional(),
  deliveryDate: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  sizeBreakdowns: z.array(z.object({ size: z.string().trim().min(1).max(20), quantity: z.number().int().min(1).max(100000) })).max(20).default([]),
}).superRefine((value, ctx) => {
  const seen = new Set<string>();
  value.sizeBreakdowns.forEach((row, index) => {
    const normalized = row.size.trim().toUpperCase();
    if (seen.has(normalized)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sizeBreakdowns", index, "size"], message: "Each size can appear only once." });
    seen.add(normalized);
  });
});

const includes = {
  customer: true,
  shop: true,
  garmentMaster: true,
  sizeBreakdowns: { orderBy: { size: "asc" as const } },
  referenceImages: { orderBy: { sortOrder: "asc" as const } },
  designs: {
    include: {
      design: true,
      assignments: { include: { master: true }, orderBy: { createdAt: "asc" as const } },
    },
    orderBy: { createdAt: "asc" as const },
  },
  payments: { orderBy: { receivedAt: "desc" as const } },
  masterAssignments: {
    include: { master: true, orderDesign: { include: { design: true } } },
    orderBy: { createdAt: "asc" as const },
  },
};

function redactOrderFinancials<T extends Record<string, unknown>>(order: T, owner: boolean) {
  if (owner) return order;
  const { totalAmountFils: _total, paidAmountFils: _paid, paymentStatus: _status, payments: _payments, ...safe } = order;
  return safe;
}

router.get("/", asyncHandler(async (req, res) => {
  const rawStatus = typeof req.query.status === "string" ? req.query.status : undefined;
  const status = rawStatus ? z.enum(statuses).parse(rawStatus) : undefined;
  const orders = await prisma.order.findMany({
    where: status ? { status } : undefined,
    include: includes,
    orderBy: { orderDate: "desc" },
  });
  res.json({ data: orders.map(order => redactOrderFinancials(order, req.user?.role === "ADMIN")) });
}));

router.get("/:id", asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: req.params.id }, include: includes });
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  const isAdmin = req.user?.role === "ADMIN";
  const canViewInvoices = isAdmin || req.user?.role === "INVOICE_CREATOR";
  const linkedInvoices = canViewInvoices
    ? await prisma.invoice.findMany({
        where: {
          OR: [
            { orderId: order.id },
            { lines: { some: { orderId: order.id } } },
          ],
        },
        select: {
          id: true,
          invoiceNo: true,
          issuedAt: true,
          totalFils: true,
        },
        orderBy: { issuedAt: "desc" },
      })
    : undefined;
  const payload = redactOrderFinancials(order, isAdmin);
  res.json({ data: linkedInvoices !== undefined ? { ...payload, linkedInvoices } : payload });
}));

router.post("/", asyncHandler(async (req, res) => {
  const parsed = orderSchema.parse(req.body);
  const input = req.user?.role === "ADMIN" ? parsed : { ...parsed, totalAmountFils: 0, paidAmountFils: 0 };
  if (input.paidAmountFils > input.totalAmountFils) {
    throw new AppError("Paid amount cannot exceed order value", 400, "INVALID_PAYMENT");
  }

  const customer = await prisma.customer.findUnique({ where: { id: input.customerId } });
  if (!customer) throw new AppError("Customer not found", 404, "CUSTOMER_NOT_FOUND");

  const garment = await prisma.garment.findFirst({ where: { name: input.garment, active: true } });
  if (!garment) throw new AppError("Garment not found or inactive", 400, "GARMENT_NOT_FOUND");

  if (input.shopId) {
    const shop = await prisma.shop.findUnique({ where: { id: input.shopId } });
    if (!shop) throw new AppError("Shop not found", 404, "SHOP_NOT_FOUND");
  }

  const count = await prisma.order.count();
  const paymentStatus = input.paidAmountFils === 0 ? "UNPAID" : input.paidAmountFils === input.totalAmountFils ? "PAID" : "PARTIAL";
  const breakdownTotal = input.sizeBreakdowns.reduce((sum, item) => sum + item.quantity, 0);
  if (input.sizeBreakdowns.length && breakdownTotal !== input.quantity) {
    throw new AppError("Size quantities must equal total quantity", 400, "INVALID_SIZE_BREAKDOWN");
  }

  const order = await prisma.$transaction(async tx => {
    const created = await tx.order.create({
      data: {
        customerId: input.customerId,
        shopId: input.shopId ?? null,
        garment: (garmentTypes as readonly string[]).includes(garment.name) ? garment.name as typeof garmentTypes[number] : "OTHER",
        garmentId: garment.id,
        description: input.description?.trim() || "",
        quantity: input.quantity,
        totalAmountFils: input.totalAmountFils,
        paidAmountFils: input.paidAmountFils,
        paymentStatus,
        deliveryDate: input.deliveryDate ? new Date(input.deliveryDate) : null,
        notes: input.notes ?? null,
        orderNo: "ORD-" + new Date().getFullYear() + "-" + String(count + 1).padStart(3, "0"),
        orderDate: input.orderDate ? new Date(input.orderDate) : new Date(),
        sizeBreakdowns: { create: input.sizeBreakdowns },
        payments: input.paidAmountFils > 0 ? {
          create: {
            amountFils: input.paidAmountFils,
            method: input.paymentMethod,
          },
        } : undefined,
      },
      include: includes,
    });
    return created;
  });
  res.status(201).json({ data: order });
}));

const orderUpdateSchema = z.object({
  shopId: idSchema.nullable().optional(), garment: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(250).optional(), quantity: z.number().int().min(1).max(100000).optional(),
  orderDate: z.string().datetime().optional(), deliveryDate: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  sizeBreakdowns: z.array(z.object({ size: z.string().trim().min(1).max(20), quantity: z.number().int().min(1).max(100000) })).max(20).optional(),
}).superRefine((value, ctx) => {
  if (!value.sizeBreakdowns) return;
  const seen = new Set<string>();
  value.sizeBreakdowns.forEach((row, index) => {
    const normalized = row.size.trim().toUpperCase();
    if (seen.has(normalized)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sizeBreakdowns", index, "size"], message: "Each size can appear only once." });
    seen.add(normalized);
  });
});
router.patch("/:id", asyncHandler(async (req, res) => {
  const input = orderUpdateSchema.parse(req.body);
  const existing = await prisma.order.findUnique({ where: { id: req.params.id }, include: { masterAssignments: true, designs: { include: { assignments: true } }, sizeBreakdowns: true } });
  if (!existing) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  const assignments = [...existing.masterAssignments, ...existing.designs.flatMap(item => item.assignments)];
  if (input.sizeBreakdowns && assignments.length) {
    const assigned = new Map<string, number>();
    for (const item of assignments) assigned.set(item.size, (assigned.get(item.size) ?? 0) + item.quantity);
    const requested = new Map(input.sizeBreakdowns.map(row => [row.size, row.quantity]));
    for (const [size, assignedQuantity] of assigned) {
      if ((requested.get(size) ?? 0) < assignedQuantity)
        throw new AppError(`Size ${size} must remain at least ${assignedQuantity} because that quantity is assigned to masters.`, 409, "ASSIGNED_SIZE_QUANTITY");
    }
  }
  const garment = input.garment ? await prisma.garment.findFirst({ where: { name: input.garment, active: true } }) : null;
  if (input.garment && !garment) throw new AppError("Garment not found or inactive", 400, "GARMENT_NOT_FOUND");
  if (input.shopId) { const shop = await prisma.shop.findUnique({ where: { id: input.shopId } }); if (!shop) throw new AppError("Shop not found", 404, "SHOP_NOT_FOUND"); }
  if (input.quantity !== undefined && existing.sizeBreakdowns.length && !input.sizeBreakdowns && input.quantity !== existing.quantity)
    throw new AppError("Include the size breakdown when changing total quantity.", 400, "SIZE_BREAKDOWN_REQUIRED");
  if (input.sizeBreakdowns && input.sizeBreakdowns.reduce((n, row) => n + row.quantity, 0) !== (input.quantity ?? existing.quantity))
    throw new AppError("Size quantities must equal total quantity", 400, "INVALID_SIZE_BREAKDOWN");
  const updated = await prisma.$transaction(async tx => {
    if (input.sizeBreakdowns) {
      await tx.orderSizeBreakdown.deleteMany({ where: { orderId: existing.id } });
      await tx.orderSizeBreakdown.createMany({ data: input.sizeBreakdowns.map(row => ({ orderId: existing.id, ...row })) });
    }
    return tx.order.update({ where: { id: existing.id }, data: {
      ...(input.shopId !== undefined ? { shopId: input.shopId } : {}),
      ...(input.garment && garment ? { garment: (garmentTypes as readonly string[]).includes(garment.name) ? garment.name as typeof garmentTypes[number] : "OTHER", garmentId: garment.id } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
      ...(input.orderDate ? { orderDate: new Date(input.orderDate) } : {}),
      ...(input.deliveryDate !== undefined ? { deliveryDate: input.deliveryDate ? new Date(input.deliveryDate) : null } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    }, include: includes });
  });
  res.json({ data: updated });
}));

router.post("/:id/reference-images", imageUpload.single("image"), asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  if (!req.file) throw new AppError("A JPG, PNG, or WEBP image is required", 400, "IMAGE_REQUIRED");
  const stored = await saveValidatedImage(req.file, "order-reference");
  const image = await prisma.orderReferenceImage.create({
    data: { orderId: order.id, fileName: stored.fileName, storagePath: stored.path, mimeType: stored.mimeType },
  });
  res.status(201).json({ data: image });
}));

router.patch("/:id/status", asyncHandler(async (req, res) => {
  const input = z.object({ status: z.enum(statuses) }).parse(req.body);
  const order = await prisma.$transaction(async tx => {
    const updated = await tx.order.update({
      where: { id: req.params.id },
      data: { status: input.status },
      include: includes,
    });
    if (input.status === "DELIVERED" || input.status === "CANCELLED") {
      await tx.masterAssignment.updateMany({
        where: {
          completedAt: null,
          OR: [
            { orderId: updated.id },
            { orderDesign: { orderId: updated.id } },
          ],
        },
        data: { completedAt: new Date() },
      });
    }
    return updated;
  }).catch(() => null);
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  res.json({ data: order });
}));

export { router as ordersRouter };
