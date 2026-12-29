import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Clock, Search, Wallet } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { createPayment, getOrders, getPayments } from "../services/api";
import type { Order, Payment, PaymentMethod } from "../types";
import { formatDate, formatKwd } from "../utils/format";

const methods: Array<{ value: PaymentMethod; label: string; color: string }> = [
  { value: "CASH", label: "Cash", color: "#059669" },
  { value: "CARD", label: "Card", color: "#0F766E" },
  { value: "BANK_TRANSFER", label: "Bank transfer", color: "#C2955B" },
  { value: "OTHER", label: "Other", color: "#64748B" },
];

export function PaymentsPage() {
  const [searchParams] = useSearchParams();
  const scopeFilter = searchParams.get("scope") ?? "";
  const [payments, setPayments] = useState<Payment[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderId, setOrderId] = useState(searchParams.get("orderId") ?? "");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setError("");
    try {
      const [paymentResult, orderResult] = await Promise.all([getPayments(), getOrders()]);
      setPayments(paymentResult.data);
      setOrders(orderResult.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load payments");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  // Keep every non-cancelled order selectable, including delivered and fully paid orders.
  // The submit handler still prevents recording more than the outstanding balance.
  const payableOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.status !== "CANCELLED" &&
          (scopeFilter !== "outstanding" || order.totalAmountFils > order.paidAmountFils),
      ),
    [orders, scopeFilter],
  );

  const totalReceived = useMemo(
    () => payments.reduce((sum, item) => sum + item.amountFils, 0),
    [payments],
  );
  const totalPending = useMemo(
    () => orders.reduce((sum, item) => sum + Math.max(0, item.totalAmountFils - item.paidAmountFils), 0),
    [orders],
  );

  const methodTotals = useMemo(
    () =>
      methods.map((m) => ({
        ...m,
        amountFils: payments
          .filter((p) => p.method === m.value)
          .reduce((sum, p) => sum + p.amountFils, 0),
      })),
    [payments],
  );

  const visiblePayments = payments.filter((payment) => {
    const value = (
      payment.order.orderNo +
      " " +
      payment.order.customer.name +
      " " +
      payment.method +
      " " +
      (payment.reference ?? "")
    ).toLowerCase();
    return (
      value.includes(query.toLowerCase()) &&
      (!searchParams.get("orderId") || payment.order.id === searchParams.get("orderId"))
    );
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const selected = payableOrders.find((order) => order.id === orderId);
    const amountFils = Math.round(Number(amount) * 1000);

    if (!selected) {
      setError("Select an order.");
      return;
    }
    if (!Number.isFinite(amountFils) || amountFils <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }
    setSaving(true);
    try {
      await createPayment({
        orderId,
        amountFils,
        method,
        reference: reference || undefined,
        notes: notes || undefined,
      });
      setAmount("");
      setReference("");
      setNotes("");
      setOrderId("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to record payment");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading payments…" />;

  const selectedOrder = payableOrders.find((item) => item.id === orderId);

  return (
    <div className="mx-auto min-w-0 w-full max-w-[1440px] space-y-5 crm-fade">
      <section>
        <p className="crm-eyebrow">Finance</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">
          Payments{scopeFilter === "outstanding" ? " · Outstanding" : ""}
        </h2>
        <p className="mt-1 text-sm text-[#5D7276]">
          Record KWD payments and track customer balances across every branch.
        </p>
      </section>

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {/* Summary Row */}
      <div className="grid gap-3 md:grid-cols-3">
        <article className="crm-card rounded-2xl p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-[#5D7276]">Total received</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-[#132A2E] tabular-nums">
                {formatKwd(totalReceived)}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Wallet className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-2 text-xs text-[#738689]">Settled KWD receipts</p>
        </article>

        <article className="crm-card rounded-2xl p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-[#5D7276]">Pending amount</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-rose-700 tabular-nums">
                {formatKwd(totalPending)}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8F2E8] text-[#8D6531]">
              <Clock className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-2 text-xs text-[#738689]">Open customer balances</p>
        </article>

        <article className="crm-card rounded-2xl p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-[#5D7276]">Transactions</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-[#132A2E] tabular-nums">
                {payments.length}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F5F3] text-[#0F766E]">
              <ArrowUpRight className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-2 text-xs text-[#738689]">Recorded entries</p>
        </article>
      </div>

      {/* Payment Method Mix */}
      {totalReceived > 0 && (
        <section className="crm-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-[#132A2E]">Payment method mix</h4>
              <p className="mt-0.5 text-xs text-[#64787B]">Distribution of received KWD payments</p>
            </div>
            <span className="rounded-full bg-[#E8F5F3] px-2.5 py-0.5 text-xs font-semibold text-[#0F766E]">
              KWD
            </span>
          </div>
          <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-[#EFEBE4]">
            {methodTotals
              .filter((m) => m.amountFils > 0)
              .map((m) => (
                <div
                  key={m.value}
                  style={{
                    width: `${Math.max(2, Math.round((m.amountFils / totalReceived) * 100))}%`,
                    backgroundColor: m.color,
                  }}
                  title={`${m.label}: ${formatKwd(m.amountFils)}`}
                />
              ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {methodTotals.map((m) => (
              <div key={m.value}>
                <p className="flex items-center gap-1.5 text-xs text-[#5D7276]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                  {m.label}
                </p>
                <p className="mt-1 text-sm font-bold text-[#132A2E] tabular-nums">
                  {formatKwd(m.amountFils)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Grid */}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="crm-card min-w-0 rounded-2xl p-5">
          <h4 className="font-semibold text-[#132A2E]">Record payment</h4>
          <p className="mt-0.5 text-xs text-[#64787B]">Enter receipt details in KWD (3 decimals).</p>
          <form onSubmit={submit} className="mt-4 min-w-0 space-y-3.5">
            <label className="block text-xs font-semibold text-[#465B5E]">
              Order
              <select
                required
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                className="mt-1 h-10 w-full px-3 text-sm"
              >
                <option value="">Choose order…</option>
                {payableOrders.map((order) => (
                  <option key={order.id} value={order.id}>
                    {order.orderNo} · {order.customer.name} ·{" "}
                    {formatKwd(Math.max(0, order.totalAmountFils - order.paidAmountFils))} due
                  </option>
                ))}
              </select>
            </label>

            {selectedOrder && (
              <p className="rounded-xl bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#546B6E]">
                Outstanding balance:{" "}
                <strong className="text-[#132A2E] tabular-nums">
                  {formatKwd(Math.max(0, selectedOrder.totalAmountFils - selectedOrder.paidAmountFils))}
                </strong>
              </p>
            )}

            <label className="block text-xs font-semibold text-[#465B5E]">
              Amount (KWD)
              <input
                required
                type="number"
                min="0.001"
                step="0.001"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.000"
                className="mt-1 h-10 w-full px-3 text-sm tabular-nums"
              />
            </label>

            <label className="block text-xs font-semibold text-[#465B5E]">
              Payment method
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="mt-1 h-10 w-full px-3 text-sm"
              >
                {methods.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-[#465B5E]">
              Reference <span className="font-normal text-[#849598]">(optional)</span>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Receipt / transaction ref"
                className="mt-1 h-10 w-full px-3 text-sm"
              />
            </label>

            <label className="block text-xs font-semibold text-[#465B5E]">
              Notes <span className="font-normal text-[#849598]">(optional)</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="mt-1 w-full px-3 py-2 text-sm"
              />
            </label>

            <button
              disabled={saving || !payableOrders.length}
              className="crm-btn-primary h-10 w-full text-sm"
            >
              {saving ? "Saving…" : "Record payment"}
            </button>
            {!payableOrders.length && (
              <p className="text-xs text-[#738689]">
                There are no available orders to record a payment.
              </p>
            )}
          </form>
        </section>

        <section className="crm-card min-w-0 overflow-hidden rounded-2xl lg:col-span-2">
          <div className="flex flex-col gap-3 border-b border-[#EEE9E0] bg-[#FAF9F6] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h4 className="font-semibold text-[#132A2E]">Payment history</h4>
              <p className="mt-0.5 text-xs text-[#64787B] tabular-nums">
                {visiblePayments.length} recorded payment{visiblePayments.length === 1 ? "" : "s"}
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#849598]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search order, customer, ref…"
                className="h-9 w-full bg-white pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-[#EEE9E0] text-left text-[11px] uppercase tracking-[0.08em] text-[#64787B]">
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Method</th>
                  <th className="px-4 py-3 font-semibold">Reference</th>
                  <th className="px-5 py-3 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {visiblePayments.map((payment) => (
                  <tr key={payment.id} className="transition hover:bg-[#FAF9F6]">
                    <td className="px-5 py-3 whitespace-nowrap text-[#546B6E]">
                      {formatDate(payment.receivedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={"/orders/" + payment.order.id}
                        className="font-semibold text-[#0F766E] tabular-nums hover:underline"
                      >
                        {payment.order.orderNo}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#132A2E]">
                      {payment.order.customer.name}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-[#F7F5F0] px-2.5 py-0.5 text-xs font-semibold text-[#465B5E]">
                        {methods.find((item) => item.value === payment.method)?.label ?? payment.method}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#64787B]">{payment.reference || "—"}</td>
                    <td className="px-5 py-3 text-right font-bold text-emerald-700 tabular-nums">
                      {formatKwd(payment.amountFils)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visiblePayments.length && (
              <div className="p-6">
                <EmptyState
                  title="No payments found"
                  description="Record a payment on the left or try clearing your search query."
                  icon={<Wallet className="h-5 w-5" />}
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
