import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { ConfirmModal } from "../components/ConfirmModal";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { PaymentStatusBadge } from "../components/StatusBadge";
import {
  createPayment,
  deletePayment,
  getBills,
  updateBillAmounts,
} from "../services/api";
import type { Invoice, Payment, PaymentMethod } from "../types";
import { formatDate, formatKwd } from "../utils/format";

type StatusFilter = "ALL" | "UNPAID" | "PARTIAL" | "PAID";
type SortMode = "order" | "status_unpaid_first" | "status_paid_first" | "balance_desc";

const METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "CASH", label: "Cash" },
  { value: "CARD", label: "Card" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "OTHER", label: "Other" },
];

const toKwdInput = (fils: number) => (fils / 1000).toFixed(3);
const parseFils = (raw: string) => Math.round(Number(raw || 0) * 1000);

function getInvoiceStatus(inv: Invoice): "UNPAID" | "PARTIAL" | "PAID" {
  const paid = inv.paidAmountFils ?? 0;
  if (inv.paymentStatus) return inv.paymentStatus;
  if (paid <= 0) return "UNPAID";
  if (paid >= inv.totalFils) return "PAID";
  return "PARTIAL";
}

function getInvoiceBalance(inv: Invoice): number {
  return Math.max(0, inv.totalFils - (inv.paidAmountFils ?? 0));
}

function getInvoiceOverpaid(inv: Invoice): number {
  return Math.max(0, (inv.paidAmountFils ?? 0) - inv.totalFils);
}

function getInvoiceOrders(inv: Invoice): { primary: string | null; extra: string[]; all: string[] } {
  const seen = new Set<string>();
  const ordered: string[] = [];
  if (inv.order?.orderNo) {
    seen.add(inv.order.orderNo);
    ordered.push(inv.order.orderNo);
  }
  for (const line of inv.lines) {
    const no = line.order?.orderNo ?? line.orderNo ?? null;
    if (no && !seen.has(no)) {
      seen.add(no);
      ordered.push(no);
    }
  }
  return {
    primary: ordered[0] ?? null,
    extra: ordered.slice(1),
    all: ordered,
  };
}

function invoiceMatchesOrderId(inv: Invoice, targetOrderId: string): boolean {
  if (inv.orderId === targetOrderId || inv.order?.id === targetOrderId) return true;
  return inv.lines.some((line) => line.orderId === targetOrderId || line.order?.id === targetOrderId);
}

export function PaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlStatus = searchParams.get("status")?.toUpperCase() ?? "";
  const scopeFilter = searchParams.get("scope") ?? "";
  const filterOrderId = searchParams.get("orderId") ?? "";
  const filterInvoiceId = searchParams.get("invoiceId") ?? "";

  const statusFilter: StatusFilter =
    urlStatus === "PAID" || urlStatus === "PARTIAL" || urlStatus === "UNPAID"
      ? urlStatus
      : "ALL";

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortMode>("order");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  // Record payment modal
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  // Delete / reverse confirmation
  const [pendingDelete, setPendingDelete] = useState<{ payment: Payment; invoiceNo: string } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  async function load() {
    setError("");
    try {
      const res = await getBills();
      setInvoices(res.data);
      if (filterInvoiceId) {
        setExpanded((prev) => new Set(prev).add(filterInvoiceId));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load invoices and payments");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setStatusFilter(nextStatus: StatusFilter) {
    const next = new URLSearchParams(searchParams);
    next.delete("scope");
    if (nextStatus === "ALL") next.delete("status");
    else next.set("status", nextStatus);
    setSearchParams(next);
  }

  function clearUrlFilters() {
    setSearch("");
    setSearchParams(new URLSearchParams());
  }

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const summary = useMemo(() => {
    let totalFils = 0;
    let paidFils = 0;
    let balanceFils = 0;
    let paidCount = 0;
    let partialCount = 0;
    let unpaidCount = 0;

    for (const inv of invoices) {
      totalFils += inv.totalFils;
      paidFils += inv.paidAmountFils ?? 0;
      balanceFils += getInvoiceBalance(inv);
      const status = getInvoiceStatus(inv);
      if (status === "PAID") paidCount += 1;
      else if (status === "PARTIAL") partialCount += 1;
      else unpaidCount += 1;
    }

    return { totalFils, paidFils, balanceFils, paidCount, partialCount, unpaidCount };
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      const status = getInvoiceStatus(inv);
      if (scopeFilter === "outstanding" && status === "PAID") return false;
      if (statusFilter !== "ALL" && status !== statusFilter) return false;
      if (filterInvoiceId && inv.id !== filterInvoiceId) return false;
      if (filterOrderId && !invoiceMatchesOrderId(inv, filterOrderId)) return false;
      if (q) {
        const orderInfo = getInvoiceOrders(inv);
        const haystack = [
          inv.invoiceNo,
          inv.customer?.name ?? "",
          inv.shop?.name ?? "",
          inv.subject ?? "",
          ...orderInfo.all,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [invoices, statusFilter, scopeFilter, filterInvoiceId, filterOrderId, search]);

  const groupedByOrder = useMemo(() => {
    const groups = new Map<string, Invoice[]>();
    for (const inv of filtered) {
      const key = getInvoiceOrders(inv).primary ?? "__MANUAL__";
      const list = groups.get(key);
      if (list) list.push(inv);
      else groups.set(key, [inv]);
    }
    return [...groups.entries()].sort(([a], [b]) => {
      if (a === "__MANUAL__") return 1;
      if (b === "__MANUAL__") return -1;
      return b.localeCompare(a);
    });
  }, [filtered]);

  const sortedFlat = useMemo(() => {
    const rankUnpaid = { UNPAID: 0, PARTIAL: 1, PAID: 2 };
    const rankPaid = { PAID: 0, PARTIAL: 1, UNPAID: 2 };
    return [...filtered].sort((a, b) => {
      if (sortBy === "status_unpaid_first") {
        return (
          rankUnpaid[getInvoiceStatus(a)] - rankUnpaid[getInvoiceStatus(b)] ||
          getInvoiceBalance(b) - getInvoiceBalance(a)
        );
      }
      if (sortBy === "status_paid_first") {
        return (
          rankPaid[getInvoiceStatus(a)] - rankPaid[getInvoiceStatus(b)] ||
          (b.paidAmountFils ?? 0) - (a.paidAmountFils ?? 0)
        );
      }
      return getInvoiceBalance(b) - getInvoiceBalance(a);
    });
  }, [filtered, sortBy]);

  function getDraftValue(inv: Invoice, field: "total" | "paid"): string {
    const key = `${inv.id}:${field}`;
    if (key in drafts) return drafts[key];
    return toKwdInput(field === "total" ? inv.totalFils : inv.paidAmountFils ?? 0);
  }

  function setDraftValue(inv: Invoice, field: "total" | "paid", value: string) {
    setDrafts((prev) => ({ ...prev, [`${inv.id}:${field}`]: value }));
  }

  async function commitAmount(inv: Invoice, field: "total" | "paid") {
    const key = `${inv.id}:${field}`;
    if (!(key in drafts)) return;
    const raw = drafts[key];
    const nextFils = parseFils(raw);
    const currentFils = field === "total" ? inv.totalFils : inv.paidAmountFils ?? 0;

    setDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });

    if (!Number.isFinite(nextFils) || nextFils < 0 || nextFils === currentFils) return;

    setSavingId(inv.id);
    setError("");
    try {
      const updated = await updateBillAmounts(
        inv.id,
        field === "total" ? { totalFils: nextFils } : { paidAmountFils: nextFils },
      );
      setInvoices((prev) => prev.map((item) => (item.id === inv.id ? updated.data : item)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update invoice amount");
    } finally {
      setSavingId(null);
    }
  }

  function openPayModal(inv: Invoice) {
    const bal = getInvoiceBalance(inv);
    setPayInvoice(inv);
    setPayAmount(bal > 0 ? toKwdInput(bal) : "");
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayMethod("CASH");
    setPayRef("");
    setPayNotes("");
  }

  async function submitPayment(e: FormEvent) {
    e.preventDefault();
    if (!payInvoice) return;
    const amountFils = parseFils(payAmount);
    if (!Number.isFinite(amountFils) || amountFils <= 0) {
      setError("Enter a valid payment amount greater than 0.000 KWD.");
      return;
    }
    setPayBusy(true);
    setError("");
    try {
      await createPayment({
        invoiceId: payInvoice.id,
        amountFils,
        method: payMethod,
        reference: payRef.trim() || undefined,
        notes: payNotes.trim() || undefined,
        receivedAt: payDate ? new Date(`${payDate}T12:00:00`).toISOString() : undefined,
      });
      setExpanded((prev) => new Set(prev).add(payInvoice.id));
      setPayInvoice(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record payment");
    } finally {
      setPayBusy(false);
    }
  }

  async function confirmDeletePayment() {
    if (!pendingDelete) return;
    setDeleteBusy(true);
    setError("");
    try {
      await deletePayment(pendingDelete.payment.id);
      setPendingDelete(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove payment");
    } finally {
      setDeleteBusy(false);
    }
  }

  function renderInvoiceRow(inv: Invoice, showOrderLabel: boolean) {
    const bal = getInvoiceBalance(inv);
    const overpaid = getInvoiceOverpaid(inv);
    const status = getInvoiceStatus(inv);
    const isExpanded = expanded.has(inv.id);
    const isSaving = savingId === inv.id;
    const orderInfo = getInvoiceOrders(inv);
    const payments = inv.payments ?? [];

    return (
      <div key={inv.id} className="px-4 py-3 transition hover:bg-[#FAF9F6]/80">
        <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[1.45fr_0.95fr_0.95fr_0.9fr_0.8fr_auto]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => toggleExpand(inv.id)}
                className="inline-flex items-center gap-1 font-semibold text-[#0F766E] tabular-nums hover:underline"
                aria-expanded={isExpanded}
              >
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                {inv.invoiceNo}
              </button>
              <Link
                to={`/bills/${inv.id}`}
                title="Open printable invoice"
                className="rounded p-0.5 text-[#849598] transition hover:text-[#0F766E]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              {orderInfo.extra.length > 0 && (
                <span className="rounded-md bg-[#F3EFE8] px-1.5 py-0.5 text-[11px] font-medium text-[#64787B]">
                  +{orderInfo.extra.join(", ")}
                </span>
              )}
              {isSaving && (
                <span className="text-[11px] font-medium text-[#0F766E]">Saving…</span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-[#64787B]">
              {showOrderLabel ? `${orderInfo.primary ?? "No linked order"} · ` : ""}
              {inv.customer?.name ?? "Customer"} · {inv.shop?.name ?? "—"} · {formatDate(inv.issuedAt)}
            </p>
          </div>

          <label className="block text-xs">
            <span className="mb-1 block font-medium text-[#64787B] md:hidden">Total (KWD)</span>
            <input
              type="number"
              step="0.001"
              min="0"
              disabled={isSaving}
              value={getDraftValue(inv, "total")}
              onChange={(e) => setDraftValue(inv, "total", e.target.value)}
              onBlur={() => void commitAmount(inv, "total")}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
              aria-label={`Total for ${inv.invoiceNo}`}
              className="h-9 w-full rounded-lg border border-[#DDD5C7] bg-white px-2.5 text-right text-xs font-semibold text-[#132A2E] tabular-nums outline-none transition focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 disabled:opacity-60"
            />
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-medium text-[#64787B] md:hidden">Paid (KWD)</span>
            <input
              type="number"
              step="0.001"
              min="0"
              disabled={isSaving}
              value={getDraftValue(inv, "paid")}
              onChange={(e) => setDraftValue(inv, "paid", e.target.value)}
              onBlur={() => void commitAmount(inv, "paid")}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
              aria-label={`Paid for ${inv.invoiceNo}`}
              className="h-9 w-full rounded-lg border border-[#DDD5C7] bg-white px-2.5 text-right text-xs font-semibold text-emerald-700 tabular-nums outline-none transition focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 disabled:opacity-60"
            />
          </label>

          <div className="flex items-center justify-between text-xs md:block md:text-right">
            <span className="font-medium text-[#64787B] md:hidden">Balance</span>
            <span
              className={`font-bold tabular-nums ${
                bal > 0 ? "text-rose-700" : "text-[#738689]"
              }`}
            >
              {formatKwd(bal)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 md:justify-center">
            <PaymentStatusBadge status={status} />
            {overpaid > 0 && (
              <span className="rounded-full bg-[#E8F5F3] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E] tabular-nums">
                +{formatKwd(overpaid)}
              </span>
            )}
          </div>

          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => openPayModal(inv)}
              className="crm-btn-primary h-8 px-3 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Pay
            </button>
          </div>
        </div>

        {isExpanded && (
          <div className="mt-3 rounded-xl border border-[#EEE9E0] bg-[#FAF9F6] p-3 text-xs">
            <div className="flex items-center justify-between gap-2 pb-2">
              <p className="font-semibold text-[#465B5E]">
                Payment entries ({payments.length})
              </p>
              <Link
                to={`/bills/${inv.id}`}
                className="font-semibold text-[#0F766E] hover:underline"
              >
                View invoice →
              </Link>
            </div>
            {payments.length ? (
              <div className="space-y-1.5">
                {payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E6E0D6] bg-white px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-[#546B6E] tabular-nums">
                        {formatDate(payment.receivedAt)}
                      </span>
                      <span className="rounded-full bg-[#F7F5F0] px-2 py-0.5 text-[11px] font-semibold text-[#465B5E]">
                        {METHODS.find((m) => m.value === payment.method)?.label ?? payment.method}
                      </span>
                      <span className="text-[#64787B]">
                        {payment.reference || payment.notes || "—"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`font-bold tabular-nums ${
                          payment.amountFils < 0 ? "text-rose-700" : "text-emerald-700"
                        }`}
                      >
                        {payment.amountFils < 0 ? "−" : ""}
                        {formatKwd(Math.abs(payment.amountFils))}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ payment, invoiceNo: inv.invoiceNo })}
                        title="Remove entry"
                        className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[#738689]">
                No payments recorded yet. Use <strong>+ Pay</strong> or edit the <strong>Paid</strong> box directly.
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  if (loading) return <LoadingState label="Loading invoice payments…" />;

  const hasUrlFilter = Boolean(filterInvoiceId || filterOrderId || scopeFilter);
  const tabs: Array<{ key: StatusFilter; label: string; count: number }> = [
    { key: "ALL", label: "All", count: invoices.length },
    { key: "UNPAID", label: "Unpaid", count: summary.unpaidCount },
    { key: "PARTIAL", label: "Partial", count: summary.partialCount },
    { key: "PAID", label: "Paid", count: summary.paidCount },
  ];

  const colHeader = (
    <div className="hidden grid-cols-[1.45fr_0.95fr_0.95fr_0.9fr_0.8fr_auto] items-center gap-3 border-b border-[#EEE9E0] bg-[#FAF9F6] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64787B] md:grid">
      <span>Invoice</span>
      <span className="text-right">Total (KWD)</span>
      <span className="text-right">Paid (KWD)</span>
      <span className="text-right">Balance</span>
      <span className="text-center">Status</span>
      <span className="text-right">Action</span>
    </div>
  );

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1440px] space-y-5 crm-fade">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="crm-eyebrow">Finance</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">
            Payments
          </h2>
          <p className="mt-1 text-sm text-[#5D7276]">
            Edit <strong>Total</strong> or <strong>Paid</strong> directly, record payments per invoice, and keep multiple invoices grouped under each order.
          </p>
        </div>
        <Link to="/bills?new=1" className="crm-btn-secondary h-10 px-4 text-xs sm:text-sm">
          <FileText className="h-4 w-4" />
          Create Invoice
        </Link>
      </section>

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="crm-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#5D7276]">Total invoiced</p>
              <p className="mt-1.5 text-xl font-bold tracking-tight text-[#132A2E] tabular-nums sm:text-2xl">
                {formatKwd(summary.totalFils)}
              </p>
            </div>
            <span className="hidden h-9 w-9 items-center justify-center rounded-xl bg-[#E8F5F3] text-[#0F766E] sm:flex">
              <FileText className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#738689]">{invoices.length} invoices</p>
        </article>

        <article className="crm-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#5D7276]">Paid</p>
              <p className="mt-1.5 text-xl font-bold tracking-tight text-emerald-700 tabular-nums sm:text-2xl">
                {formatKwd(summary.paidFils)}
              </p>
            </div>
            <span className="hidden h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 sm:flex">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#738689]">{summary.paidCount} fully paid</p>
        </article>

        <article className="crm-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#5D7276]">Balance pending</p>
              <p className="mt-1.5 text-xl font-bold tracking-tight text-rose-700 tabular-nums sm:text-2xl">
                {formatKwd(summary.balanceFils)}
              </p>
            </div>
            <span className="hidden h-9 w-9 items-center justify-center rounded-xl bg-[#F8F2E8] text-[#8D6531] sm:flex">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#738689]">
            {summary.unpaidCount} unpaid · {summary.partialCount} partial
          </p>
        </article>

        <article className="crm-card rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[#5D7276]">Status split</p>
          <p className="mt-1.5 text-xl font-bold tracking-tight text-[#0F766E] tabular-nums sm:text-2xl">
            {summary.paidCount} / {summary.partialCount} / {summary.unpaidCount}
          </p>
          <p className="mt-1.5 text-xs text-[#738689]">Paid / Partial / Unpaid</p>
        </article>
      </div>

      {/* Main Grouped Invoice List */}
      <section className="crm-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-[#EEE9E0] bg-[#FAF9F6] p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-1.5 overflow-x-auto whitespace-nowrap">
            {tabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={
                    "rounded-full px-3 py-1.5 text-xs font-semibold transition " +
                    (active
                      ? "bg-[#0F766E] text-white shadow-sm"
                      : "border border-[#E6E0D6] bg-white text-[#546B6E] hover:border-[#0F766E]/40 hover:text-[#132A2E]")
                  }
                >
                  {tab.label}{" "}
                  <span className={active ? "ml-1 opacity-85 tabular-nums" : "ml-1 text-[#849598] tabular-nums"}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#849598]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order, invoice, customer…"
                className="h-9 w-full bg-white pl-9 pr-3 text-xs"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              aria-label="Sort invoices"
              className="h-9 bg-white px-3 text-xs font-medium"
            >
              <option value="order">Sort: Grouped by Order No.</option>
              <option value="status_unpaid_first">Sort: Unpaid → Partial → Paid</option>
              <option value="status_paid_first">Sort: Paid → Partial → Unpaid</option>
              <option value="balance_desc">Sort: Highest balance first</option>
            </select>
            {hasUrlFilter && (
              <button
                type="button"
                onClick={clearUrlFilters}
                className="crm-btn-secondary h-9 px-3 text-xs"
              >
                Clear filter
              </button>
            )}
          </div>
        </div>

        {!filtered.length ? (
          <div className="p-6">
            <EmptyState
              title="No matching invoices"
              description="Adjust your filters or create an invoice to start tracking payments."
              icon={<Wallet className="h-5 w-5" />}
            />
          </div>
        ) : sortBy === "order" ? (
          <div className="divide-y divide-[#E6E0D6]">
            {colHeader}
            {groupedByOrder.map(([groupKey, items]) => {
              const gTotal = items.reduce((s, i) => s + i.totalFils, 0);
              const gPaid = items.reduce((s, i) => s + (i.paidAmountFils ?? 0), 0);
              const gBal = items.reduce((s, i) => s + getInvoiceBalance(i), 0);
              const heading =
                groupKey === "__MANUAL__"
                  ? "No linked order (Manual / Legacy)"
                  : `${groupKey} · ${items[0].customer?.name ?? "Customer"}`;

              return (
                <div key={groupKey}>
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F4F1EA]/80 px-4 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#132A2E]">{heading}</span>
                      <span className="rounded-full border border-[#E6E0D6] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0F766E] tabular-nums">
                        {items.length} invoice{items.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums sm:text-xs">
                      <span className="text-[#64787B]">
                        Total: <strong className="text-[#132A2E]">{formatKwd(gTotal)}</strong>
                      </span>
                      <span className="text-[#64787B]">
                        Paid: <strong className="text-emerald-700">{formatKwd(gPaid)}</strong>
                      </span>
                      <span className="text-[#64787B]">
                        Balance:{" "}
                        <strong className={gBal > 0 ? "text-rose-700" : "text-[#738689]"}>
                          {formatKwd(gBal)}
                        </strong>
                      </span>
                    </div>
                  </div>
                  <div className="divide-y divide-[#F0ECE4]">
                    {items.map((inv) => renderInvoiceRow(inv, false))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-[#F0ECE4]">
            {colHeader}
            {sortedFlat.map((inv) => renderInvoiceRow(inv, true))}
          </div>
        )}

        <div className="border-t border-[#EEE9E0] bg-[#FAF9F6] px-4 py-2.5 text-xs text-[#738689]">
          Tip: Edit <strong>Total</strong> or <strong>Paid</strong> inline and press Enter (or click outside). Balance and status recalculate automatically and sync to the Dashboard.
        </div>
      </section>

      {/* Record Payment Modal */}
      {payInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-payment-modal-title"
        >
          <button
            type="button"
            aria-label="Close payment modal"
            onClick={() => setPayInvoice(null)}
            className="absolute inset-0 bg-[#0A2227]/45 backdrop-blur-[1px]"
          />
          <div className="relative w-full max-w-md rounded-2xl border border-[#E6E0D6] bg-white p-6 shadow-2xl crm-fade">
            <button
              type="button"
              onClick={() => setPayInvoice(null)}
              aria-label="Close"
              className="absolute right-4 top-4 rounded-lg p-1 text-[#64787B] hover:bg-[#F7F5F0] hover:text-[#132A2E]"
            >
              <X className="h-4 w-4" />
            </button>
            <p className="crm-eyebrow">Record payment</p>
            <h3 id="record-payment-modal-title" className="mt-1 text-lg font-bold text-[#132A2E] tabular-nums">
              {payInvoice.invoiceNo}
            </h3>
            <p className="text-xs text-[#64787B]">
              {getInvoiceOrders(payInvoice).primary ?? "No linked order"} ·{" "}
              {payInvoice.customer?.name ?? "Customer"}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#FAF9F6] p-3 text-center text-xs">
              <div>
                <p className="text-[#738689]">Total</p>
                <p className="mt-0.5 font-bold text-[#132A2E] tabular-nums">
                  {formatKwd(payInvoice.totalFils)}
                </p>
              </div>
              <div>
                <p className="text-[#738689]">Paid</p>
                <p className="mt-0.5 font-bold text-emerald-700 tabular-nums">
                  {formatKwd(payInvoice.paidAmountFils ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-[#738689]">Balance</p>
                <p className="mt-0.5 font-bold text-rose-700 tabular-nums">
                  {formatKwd(getInvoiceBalance(payInvoice))}
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void submitPayment(e)} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="block font-semibold text-[#465B5E]">
                  Amount (KWD)
                  <input
                    required
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="0.000"
                    className="mt-1 h-10 w-full px-3 text-sm font-normal tabular-nums"
                  />
                </label>
                <label className="block font-semibold text-[#465B5E]">
                  Payment date
                  <input
                    required
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="mt-1 h-10 w-full px-3 text-sm font-normal"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block font-semibold text-[#465B5E]">
                  Method
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className="mt-1 h-10 w-full px-3 text-sm font-normal"
                  >
                    {METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block font-semibold text-[#465B5E]">
                  Reference <span className="font-normal text-[#849598]">(optional)</span>
                  <input
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="KNET / Receipt #"
                    className="mt-1 h-10 w-full px-3 text-sm font-normal"
                  />
                </label>
              </div>
              <label className="block font-semibold text-[#465B5E]">
                Notes <span className="font-normal text-[#849598]">(optional)</span>
                <textarea
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  rows={2}
                  className="mt-1 w-full px-3 py-2 text-sm font-normal"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayInvoice(null)}
                  className="crm-btn-secondary h-9 px-4 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={payBusy}
                  className="crm-btn-primary h-9 px-4 text-xs"
                >
                  {payBusy ? "Saving…" : "Save payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Remove payment entry?"
        description={
          pendingDelete
            ? `Remove ${pendingDelete.payment.amountFils < 0 ? "−" : ""}${formatKwd(Math.abs(pendingDelete.payment.amountFils))} from ${pendingDelete.invoiceNo}? The invoice paid amount, balance, and status will be recalculated automatically.`
            : ""
        }
        confirmLabel="Remove entry"
        tone="danger"
        busy={deleteBusy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDeletePayment()}
      />
    </div>
  );
}
