import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../middleware/errorHandler.js";
import { adminOnly } from "../middleware/auth.js";

const router = Router();
router.use(adminOnly);

const methods = ["CASH", "CARD", "BANK_TRANSFER", "OTHER"] as const;
const paymentSchema = z
  .object({
    invoiceId: z.string().min(1).optional(),
    orderId: z.string().min(1).optional(),
    amountFils: z.number().int().positive(),
    method: z.enum(methods),
    reference: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(500).optional(),
    receivedAt: z.string().datetime().optional(),
  })
  .refine(data => Boolean(data.invoiceId || data.orderId), {
    message: "Either invoiceId or orderId is required",
  });

const computePaymentStatus = (totalFils: number, paidAmountFils: number) =>
  paidAmountFils <= 0 ? "UNPAID" : paidAmountFils >= totalFils ? "PAID" : "PARTIAL";

const paymentInclude = {
  order: {
    include: {
      customer: true,
      shop: true,
    },
  },
  invoice: {
    select: {
      id: true,
      invoiceNo: true,
      totalFils: true,
      paidAmountFils: true,
      paymentStatus: true,
      customer: true,
      shop: true,
    },
  },
} as const;

router.get("/", asyncHandler(async (req, res) => {
  const orderId = typeof req.query.orderId === "string" && req.query.orderId ? req.query.orderId : undefined;
  const invoiceId = typeof req.query.invoiceId === "string" && req.query.invoiceId ? req.query.invoiceId : undefined;
  const payments = await prisma.payment.findMany({
    where: {
      ...(orderId ? { orderId } : {}),
      ...(invoiceId ? { invoiceId } : {}),
    },
    include: paymentInclude,
    orderBy: { receivedAt: "desc" },
    take: 500,
  });
  res.json({ data: payments });
}));

router.post("/", asyncHandler(async (req, res) => {
  const input = paymentSchema.parse(req.body);

  const payment = await prisma.$transaction(async tx => {
    if (input.invoiceId) {
      const invoice = await tx.invoice.findUnique({ where: { id: input.invoiceId } });
      if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");

      const nextPaid = invoice.paidAmountFils + input.amountFils;
      const created = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          orderId: input.orderId ?? invoice.orderId ?? null,
          amountFils: input.amountFils,
          method: input.method,
          reference: input.reference || null,
          notes: input.notes || null,
          receivedAt: input.receivedAt ? new Date(input.receivedAt) : new Date(),
        },
        include: paymentInclude,
      });

      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmountFils: nextPaid,
          paymentStatus: computePaymentStatus(invoice.totalFils, nextPaid),
        },
      });

      return created;
    }

    const order = await tx.order.findUnique({ where: { id: input.orderId! } });
    if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
    if (order.status === "CANCELLED") throw new AppError("Cannot record payment for a cancelled order", 400, "ORDER_CANCELLED");

    const nextPaid = order.paidAmountFils + input.amountFils;
    const created = await tx.payment.create({
      data: {
        orderId: order.id,
        amountFils: input.amountFils,
        method: input.method,
        reference: input.reference || null,
        notes: input.notes || null,
        receivedAt: input.receivedAt ? new Date(input.receivedAt) : new Date(),
      },
      include: paymentInclude,
    });

    await tx.order.update({
      where: { id: order.id },
      data: {
        paidAmountFils: nextPaid,
        paymentStatus: computePaymentStatus(order.totalAmountFils, nextPaid),
      },
    });

    return created;
  });

  res.status(201).json({ data: payment });
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  await prisma.$transaction(async tx => {
    const existing = await tx.payment.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");

    await tx.payment.delete({ where: { id: existing.id } });

    if (existing.invoiceId) {
      const invoice = await tx.invoice.findUnique({ where: { id: existing.invoiceId } });
      if (invoice) {
        const nextPaid = Math.max(0, invoice.paidAmountFils - existing.amountFils);
        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            paidAmountFils: nextPaid,
            paymentStatus: computePaymentStatus(invoice.totalFils, nextPaid),
          },
        });
      }
    } else if (existing.orderId) {
      const order = await tx.order.findUnique({ where: { id: existing.orderId } });
      if (order) {
        const nextPaid = Math.max(0, order.paidAmountFils - existing.amountFils);
        await tx.order.update({
          where: { id: order.id },
          data: {
            paidAmountFils: nextPaid,
            paymentStatus: computePaymentStatus(order.totalAmountFils, nextPaid),
          },
        });
      }
    }
  });

  res.status(204).send();
}));

export { router as paymentsRouter };
