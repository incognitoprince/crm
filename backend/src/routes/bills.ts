import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../middleware/errorHandler.js";
import { adminOnly, invoiceAccess } from "../middleware/auth.js";
import { imageUpload, saveValidatedImage, deleteStoredImage } from "../utils/imageUpload.js";

const router = Router();
router.use(invoiceAccess);

const computePaymentStatus = (totalFils: number, paidAmountFils: number) =>
  paidAmountFils <= 0 ? "UNPAID" : paidAmountFils >= totalFils ? "PAID" : "PARTIAL";

const amountsSchema = z.object({
  totalFils: z.coerce.number().int().nonnegative().max(1000000000).optional(),
  paidAmountFils: z.coerce.number().int().nonnegative().max(1000000000).optional(),
  note: z.string().trim().max(500).optional(),
});

const lineSchema = z.object({
  orderId: z.string().optional().nullable(),
  orderNo: z.string().trim().max(80).optional().nullable(),
  orderDate: z.string().datetime().optional().nullable(),
  imagePath: z.string().trim().max(1000).optional().nullable(),
  description: z.string().trim().max(300).default(""),
  sizeBreakdowns: z.array(z.object({ size: z.string().trim().min(1).max(30), quantity: z.coerce.number().int().positive() })).optional(),
  quantity: z.coerce.number().int().positive(),
  unitPriceFils: z.coerce.number().int().nonnegative(),
});

const billSchema = z.object({
  invoiceNo: z.string().trim().max(80).optional().nullable(),
  issuedAt: z.string().datetime().optional().nullable(),
  shopId: z.string().min(1),
  customerId: z.string().min(1),
  subject: z.string().trim().max(300).optional().nullable(),
  modelNo: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  rawMaterialImagePath: z.string().trim().max(1000).optional().nullable(),
  rawMaterialDetails: z.string().trim().max(500).optional().nullable(),
  rawMaterialPriceFils: z.coerce.number().int().nonnegative().max(1000000000).optional().nullable(),
  lines: z.array(lineSchema).min(1),
});

const include = {
  shop: true,
  customer: true,
  lines: { include: { order: { include: { customer: true, shop: true, sizeBreakdowns: true } } }, orderBy: { createdAt: "asc" } },
  order: { include: { customer: true, shop: true, payments: { orderBy: { receivedAt: "asc" } }, sizeBreakdowns: true } },
  payments: { orderBy: { receivedAt: "desc" } },
} as const;

router.get("/", asyncHandler(async (_req, res) => {
  const invoices = await prisma.invoice.findMany({ include, orderBy: { issuedAt: "desc" }, take: 1000 });
  res.json({ data: invoices });
}));

router.get("/:id", asyncHandler(async (req, res) => {
  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id }, include });
  if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  res.json({ data: invoice });
}));

router.post("/", asyncHandler(async (req, res) => {
  const input = billSchema.parse(req.body);
  const shop = await prisma.shop.findUnique({ where: { id: input.shopId } });
  const customer = await prisma.customer.findUnique({ where: { id: input.customerId } });
  if (!shop || !shop.active) throw new AppError("Shop not found or inactive", 400, "SHOP_NOT_FOUND");
  if (!customer) throw new AppError("Customer not found", 400, "CUSTOMER_NOT_FOUND");

  const orderIds = [...new Set(input.lines.map(line => line.orderId).filter(Boolean) as string[])];
  const orders = orderIds.length ? await prisma.order.findMany({ where: { id: { in: orderIds } }, include: { sizeBreakdowns: true } }) : [];
  if (orders.length !== orderIds.length) throw new AppError("One or more selected orders were not found", 400, "ORDER_NOT_FOUND");
  if (orders.some(order => order.customerId !== customer.id)) throw new AppError("Invoice lines must belong to the selected customer", 400, "CUSTOMER_MISMATCH");
  if (orders.some(order => order.status === "CANCELLED")) throw new AppError("Cancelled orders cannot be billed", 400, "ORDER_CANCELLED");

  const linesTotalFils = input.lines.reduce((sum, line) => sum + line.quantity * line.unitPriceFils, 0);
  const rawMaterialPriceFils = input.rawMaterialPriceFils && input.rawMaterialPriceFils > 0 ? input.rawMaterialPriceFils : null;
  const totalFils = linesTotalFils + (rawMaterialPriceFils ?? 0);
  const year = new Date().getFullYear();
  const count = await prisma.invoice.count();
  const invoice = await prisma.invoice.create({
    data: {
      invoiceNo: input.invoiceNo?.trim() || `INV-${year}-${String(count + 1).padStart(4, "0")}`,
      issuedAt: input.issuedAt ? new Date(input.issuedAt) : new Date(),
      shopId: shop.id,
      customerId: customer.id,
      orderId: orderIds[0] ?? null,
      subject: input.subject ?? null,
      modelNo: input.modelNo ?? null,
      notes: input.notes ?? null,
      rawMaterialImagePath: input.rawMaterialImagePath ?? null,
      rawMaterialDetails: input.rawMaterialDetails?.trim() || null,
      rawMaterialPriceFils,
      totalFils,
      paidAmountFils: 0,
      paymentStatus: "UNPAID",
      lines: { create: input.lines.map(line => { const linkedOrder = orders.find(order => order.id === line.orderId); const sizeBreakdowns = line.sizeBreakdowns ?? linkedOrder?.sizeBreakdowns.map(item => ({ size: item.size, quantity: item.quantity })); return { orderId: line.orderId ?? null, orderNo: linkedOrder?.orderNo ?? line.orderNo ?? null, imagePath: line.imagePath ?? null, description: line.description, ...(sizeBreakdowns?.length ? { sizeBreakdowns } : {}), quantity: line.quantity, unitPriceFils: line.unitPriceFils, totalFils: line.quantity * line.unitPriceFils, orderDate: line.orderDate ? new Date(line.orderDate) : null }; }) },
    },
    include,
  });
  res.status(201).json({ data: invoice });
}));

router.patch("/:id/amounts", adminOnly, asyncHandler(async (req, res) => {
  const input = amountsSchema.parse(req.body);
  if (input.totalFils === undefined && input.paidAmountFils === undefined) {
    throw new AppError("Provide totalFils or paidAmountFils to update", 400, "NO_FIELDS_TO_UPDATE");
  }

  const updated = await prisma.$transaction(async tx => {
    const existing = await tx.invoice.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");

    const nextTotal = input.totalFils ?? existing.totalFils;
    const nextPaid = input.paidAmountFils ?? existing.paidAmountFils;
    const diff = nextPaid - existing.paidAmountFils;

    if (diff !== 0) {
      await tx.payment.create({
        data: {
          invoiceId: existing.id,
          orderId: existing.orderId ?? null,
          amountFils: diff,
          method: "OTHER",
          reference: "Manual edit",
          notes: input.note || (diff > 0 ? "Manual paid amount adjustment" : "Manual paid amount reduction"),
          receivedAt: new Date(),
        },
      });
    }

    return tx.invoice.update({
      where: { id: existing.id },
      data: {
        totalFils: nextTotal,
        paidAmountFils: nextPaid,
        paymentStatus: computePaymentStatus(nextTotal, nextPaid),
      },
      include,
    });
  });

  res.json({ data: updated });
}));


router.patch("/:id", asyncHandler(async (req, res) => {
  const input = billSchema.parse(req.body);
  const existing = await prisma.invoice.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");

  const shop = await prisma.shop.findUnique({ where: { id: input.shopId } });
  const customer = await prisma.customer.findUnique({ where: { id: input.customerId } });
  if (!shop || !shop.active) throw new AppError("Shop not found or inactive", 400, "SHOP_NOT_FOUND");
  if (!customer) throw new AppError("Customer not found", 400, "CUSTOMER_NOT_FOUND");

  const orderIds = [...new Set(input.lines.map(line => line.orderId).filter(Boolean) as string[])];
  const orders = orderIds.length ? await prisma.order.findMany({ where: { id: { in: orderIds } }, include: { sizeBreakdowns: true } }) : [];
  if (orders.length !== orderIds.length) throw new AppError("One or more selected orders were not found", 400, "ORDER_NOT_FOUND");
  if (orders.some(order => order.customerId !== customer.id)) throw new AppError("Invoice lines must belong to the selected customer", 400, "CUSTOMER_MISMATCH");
  if (orders.some(order => order.status === "CANCELLED")) throw new AppError("Cancelled orders cannot be billed", 400, "ORDER_CANCELLED");

  const linesTotalFils = input.lines.reduce((sum, line) => sum + line.quantity * line.unitPriceFils, 0);
  const rawMaterialPriceFils = input.rawMaterialPriceFils && input.rawMaterialPriceFils > 0 ? input.rawMaterialPriceFils : null;
  const totalFils = linesTotalFils + (rawMaterialPriceFils ?? 0);
  const nextRawMaterialImagePath = input.rawMaterialImagePath !== undefined ? (input.rawMaterialImagePath ?? null) : existing.rawMaterialImagePath;
  const invoice = await prisma.invoice.update({
    where: { id: existing.id },
    data: {
      invoiceNo: input.invoiceNo?.trim() || existing.invoiceNo,
      issuedAt: input.issuedAt ? new Date(input.issuedAt) : existing.issuedAt,
      shopId: shop.id,
      customerId: customer.id,
      orderId: orderIds[0] ?? null,
      subject: input.subject ?? null,
      modelNo: input.modelNo ?? null,
      notes: input.notes ?? null,
      rawMaterialImagePath: nextRawMaterialImagePath,
      rawMaterialDetails: input.rawMaterialDetails?.trim() || null,
      rawMaterialPriceFils,
      totalFils,
      paymentStatus: computePaymentStatus(totalFils, existing.paidAmountFils),
      lines: {
        deleteMany: {},
        create: input.lines.map(line => {
          const linkedOrder = orders.find(order => order.id === line.orderId);
          const sizeBreakdowns = line.sizeBreakdowns ?? linkedOrder?.sizeBreakdowns.map(item => ({ size: item.size, quantity: item.quantity }));
          return {
            orderId: line.orderId ?? null,
            orderNo: linkedOrder?.orderNo ?? line.orderNo ?? null,
            imagePath: line.imagePath ?? null,
            description: line.description,
            ...(sizeBreakdowns?.length ? { sizeBreakdowns } : {}),
            quantity: line.quantity,
            unitPriceFils: line.unitPriceFils,
            totalFils: line.quantity * line.unitPriceFils,
            orderDate: line.orderDate ? new Date(line.orderDate) : null,
          };
        }),
      },
    },
    include,
  }).catch(error => {
    if (error?.code === "P2002") throw new AppError("Invoice number already exists", 409, "INVOICE_EXISTS");
    throw error;
  });

  if (existing.rawMaterialImagePath && existing.rawMaterialImagePath !== nextRawMaterialImagePath) {
    await deleteStoredImage(existing.rawMaterialImagePath);
  }

  res.json({ data: invoice });
}));


router.post("/:id/lines/:lineId/image", imageUpload.single("image"), asyncHandler(async (req, res) => {
  const line = await prisma.invoiceLine.findFirst({ where: { id: req.params.lineId, invoiceId: req.params.id } });
  if (!line) throw new AppError("Invoice line not found", 404, "INVOICE_LINE_NOT_FOUND");
  if (!req.file) throw new AppError("A JPG, PNG, or WEBP image is required", 400, "IMAGE_REQUIRED");
  const stored = await saveValidatedImage(req.file, "invoice-line");
  await deleteStoredImage(line.imagePath);
  const updated = await prisma.invoiceLine.update({ where: { id: line.id }, data: { imagePath: stored.path }, include });
  res.status(201).json({ data: updated });
}));

router.post("/:id/model-image", imageUpload.single("image"), asyncHandler(async (req, res) => {
  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id } });
  if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  if (!req.file) throw new AppError("A JPG, PNG, or WEBP image is required", 400, "IMAGE_REQUIRED");
  const stored = await saveValidatedImage(req.file, "invoice-model");
  await deleteStoredImage(invoice.modelImagePath);
  const updated = await prisma.invoice.update({ where: { id: invoice.id }, data: { modelImagePath: stored.path }, include });
  res.status(201).json({ data: updated });
}));

router.post("/:id/raw-material-image", imageUpload.single("image"), asyncHandler(async (req, res) => {
  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id } });
  if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  if (!req.file) throw new AppError("A JPG, PNG, or WEBP image is required", 400, "IMAGE_REQUIRED");
  const stored = await saveValidatedImage(req.file, "invoice-raw-material");
  await deleteStoredImage(invoice.rawMaterialImagePath);
  const updated = await prisma.invoice.update({ where: { id: invoice.id }, data: { rawMaterialImagePath: stored.path }, include });
  res.status(201).json({ data: updated });
}));

export { router as billsRouter };
