import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getBills } from "../services/api";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import type { Invoice } from "../types";

type PaymentState = "PAID" | "PARTIAL" | "UNPAID";
type InvoiceRow = { invoice: Invoice; orderNo: string; paid: number; balance: number; paymentState: PaymentState };

const money = (fils: number) => "KWD " + (fils / 1000).toFixed(3);
const dateLabel = (value: string) => new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

function paymentFor(invoice: Invoice): Pick<InvoiceRow, "paid" | "balance" | "paymentState" | "orderNo"> {
  const linked = new Map<string, NonNullable<Invoice["order"]>>();
  if (invoice.order) linked.set(invoice.order.id, invoice.order);
  for (const line of invoice.lines) if (line.order) linked.set(line.order.id, line.order);
  const orders = [...linked.values()];
  const paid = orders.reduce((sum, order) => sum + order.paidAmountFils, 0);
  const balance = orders.reduce((sum, order) => sum + Math.max(order.totalAmountFils - order.paidAmountFils, 0), 0);
  const paymentState: PaymentState = orders.length === 0 || orders.every(order => order.paymentStatus === "UNPAID")
    ? "UNPAID"
    : orders.every(order => order.paymentStatus === "PAID") ? "PAID" : "PARTIAL";
  const orderNo = invoice.order?.orderNo ?? invoice.lines.find(line => line.orderNo)?.orderNo ?? "—";
  return { paid, balance, paymentState, orderNo };
}

function StatusPill({ status }: { status: PaymentState }) {
  const styles: Record<PaymentState, string> = {
    PAID: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
    PARTIAL: "bg-amber-50 text-amber-700 ring-amber-600/15",
    UNPAID: "bg-rose-50 text-rose-700 ring-rose-600/15",
  };
  const labels: Record<PaymentState, string> = { PAID: "Paid", PARTIAL: "Partially paid", UNPAID: "Unpaid" };
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${styles[status]}`}>{labels[status]}</span>;
}

export function InvoiceListingPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [shopId, setShopId] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  useEffect(() => {
    getBills().then(result => setInvoices(result.data))
      .catch(reason => setError(reason instanceof Error ? reason.message : "Unable to load invoices"))
      .finally(() => setLoading(false));
  }, []);

  const rows = useMemo<InvoiceRow[]>(() => invoices.map(invoice => ({ invoice, ...paymentFor(invoice) })), [invoices]);
  const shops = useMemo(() => [...new Map(invoices.filter(invoice => invoice.shop).map(invoice => [invoice.shop!.id, invoice.shop!])).values()], [invoices]);
  const filtered = useMemo(() => rows.filter(row => {
    const invoice = row.invoice;
    const term = query.trim().toLowerCase();
    const matchesQuery = !term || [invoice.invoiceNo, invoice.customer?.name, row.orderNo, invoice.subject, invoice.modelNo].some(value => value?.toLowerCase().includes(term));
    const date = new Date(invoice.issuedAt).toISOString().slice(0, 10);
    return matchesQuery
      && (status === "ALL" || row.paymentState === status)
      && (shopId === "ALL" || invoice.shopId === shopId)
      && (!fromDate || date >= fromDate)
      && (!toDate || date <= toDate);
  }), [rows, query, status, shopId, fromDate, toDate]);

  useEffect(() => { setPage(1); }, [query, status, shopId, fromDate, toDate]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const totals = useMemo(() => ({
    count: rows.length,
    paid: rows.filter(row => row.paymentState === "PAID").length,
    partial: rows.filter(row => row.paymentState === "PARTIAL").length,
    unpaid: rows.filter(row => row.paymentState === "UNPAID").length,
  }), [rows]);

  function exportCsv() {
    const headers = ["Invoice No", "Shop", "Customer", "Order", "Invoice Date", "Invoice Total (KWD)", "Paid (KWD)", "Balance (KWD)", "Payment Status"];
    const values = filtered.map(row => [row.invoice.invoiceNo, row.invoice.shop?.name ?? "", row.invoice.customer?.name ?? "", row.orderNo, dateLabel(row.invoice.issuedAt), (row.invoice.totalFils / 1000).toFixed(3), (row.paid / 1000).toFixed(3), (row.balance / 1000).toFixed(3), row.paymentState]);
    const csv = [headers, ...values].map(line => line.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "tailoring-invoices.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <LoadingState label="Loading invoices…" />;

  const cards: { label: string; value: number; detail: string; icon: string; accent: string; tone: string; filter: string }[] = [
    { label: "Total invoices", value: totals.count, detail: "All recorded invoices", icon: "▤", accent: "text-slate-700", tone: "bg-slate-100", filter: "ALL" },
    { label: "Paid", value: totals.paid, detail: "Fully settled", icon: "✓", accent: "text-emerald-700", tone: "bg-emerald-50", filter: "PAID" },
    { label: "Partially paid", value: totals.partial, detail: "Payment received", icon: "◐", accent: "text-amber-700", tone: "bg-amber-50", filter: "PARTIAL" },
    { label: "Unpaid", value: totals.unpaid, detail: "Awaiting payment", icon: "○", accent: "text-rose-700", tone: "bg-rose-50", filter: "UNPAID" },
  ];

  return <main className="mx-auto w-full max-w-[1440px] space-y-6 pb-8">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Finance / Billing</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Invoices</h1>
        <p className="mt-1 text-sm text-slate-500">Manage customer invoices, review payment progress and access bill documents.</p>
      </div>
      <Link to="/bills?new=1" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#17324d] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#244765]">
        <span className="text-lg leading-none">+</span> Create Invoice
      </Link>
    </header>

    {error && <ErrorState message={error} />}

    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(card => {
        const selected = status === card.filter;
        return <button key={card.label} type="button" aria-pressed={selected} onClick={() => setStatus(card.filter)} className={`group w-full cursor-pointer rounded-2xl border bg-white p-4 text-left shadow-[0_2px_12px_rgba(15,23,42,.035)] transition duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:p-5 ${selected ? "border-teal-600 ring-2 ring-teal-600/15" : "border-slate-200/80"}`}>
          <div className="flex items-start justify-between">
            <div><p className="text-sm font-medium text-slate-500">{card.label}</p><p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">{card.value}</p></div>
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-lg font-semibold ${card.tone} ${card.accent}`}>{card.icon}</span>
          </div>
          <p className="mt-3 text-xs text-slate-400">{card.detail}</p>
        </button>;
      })}
    </section>

    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_24px_rgba(15,23,42,.045)]">
      <div className="border-b border-slate-100 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div><h2 className="text-base font-semibold text-slate-900">Invoice history</h2><p className="mt-1 text-xs text-slate-500">Showing {filtered.length} of {rows.length} invoices</p></div>
          <button type="button" onClick={exportCsv} disabled={!filtered.length} className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Export CSV</button>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_repeat(4,minmax(130px,1fr))]">
          <label className="relative block"><span className="sr-only">Search invoices</span><span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">⌕</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search invoice, customer or order…" className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/10" /></label>
          <select aria-label="Payment status" value={status} onChange={event => setStatus(event.target.value)} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-600"><option value="ALL">All payment statuses</option><option value="PAID">Paid</option><option value="PARTIAL">Partially paid</option><option value="UNPAID">Unpaid</option></select>
          <select aria-label="Shop" value={shopId} onChange={event => setShopId(event.target.value)} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-600"><option value="ALL">All shops</option>{shops.map(shop => <option key={shop.id} value={shop.id}>{shop.name}</option>)}</select>
          <div className="relative min-w-0"><input aria-label="From date" type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} className={`date-filter-input h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-600 ${fromDate ? "has-value text-slate-700" : "text-transparent"}`} />{!fromDate && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-slate-400">From date</span>}</div>
          <div className="relative min-w-0"><input aria-label="To date" type="date" value={toDate} onChange={event => setToDate(event.target.value)} className={`date-filter-input h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-600 ${toDate ? "has-value text-slate-700" : "text-transparent"}`} />{!toDate && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-slate-400">To date</span>}</div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-left text-sm">
          <thead><tr className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-[0.09em] text-slate-500">
            <th className="px-5 py-3.5">Invoice</th><th className="px-4 py-3.5">Customer / Order</th><th className="px-4 py-3.5">Shop</th><th className="px-4 py-3.5">Date</th><th className="px-4 py-3.5 text-right">Total</th><th className="px-4 py-3.5 text-right">Paid</th><th className="px-4 py-3.5 text-right">Balance</th><th className="px-4 py-3.5">Status</th><th className="px-5 py-3.5 text-right">Actions</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {pageRows.map(row => <tr key={row.invoice.id} className="transition hover:bg-slate-50/70">
              <td className="px-5 py-4"><Link to={`/bills/${row.invoice.id}`} className="font-semibold text-[#176b70] hover:underline">{row.invoice.invoiceNo}</Link><p className="mt-1 text-xs text-slate-400">{row.invoice.subject || row.invoice.modelNo || "Customer invoice"}</p></td>
              <td className="px-4 py-4"><p className="font-medium text-slate-800">{row.invoice.customer?.name ?? "—"}</p><p className="mt-1 text-xs text-slate-500">{row.orderNo === "—" ? "No linked order" : row.orderNo}</p></td>
              <td className="px-4 py-4 text-slate-600">{row.invoice.shop?.name ?? "—"}</td>
              <td className="px-4 py-4 whitespace-nowrap text-slate-600">{dateLabel(row.invoice.issuedAt)}</td>
              <td className="px-4 py-4 text-right font-semibold tabular-nums text-slate-800">{money(row.invoice.totalFils)}</td>
              <td className="px-4 py-4 text-right tabular-nums text-emerald-700">{money(row.paid)}</td>
              <td className="px-4 py-4 text-right tabular-nums text-slate-700">{money(row.balance)}</td>
              <td className="px-4 py-4"><StatusPill status={row.paymentState} /></td>
              <td className="px-5 py-4"><div className="flex justify-end gap-2"><Link to={`/bills/${row.invoice.id}`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">View</Link><Link to={`/bills?edit=${row.invoice.id}`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Edit</Link></div></td>
            </tr>)}
            {!filtered.length && <tr><td colSpan={9} className="px-5 py-14 text-center"><p className="font-medium text-slate-700">No invoices found</p><p className="mt-1 text-sm text-slate-400">Try changing your search or filters.</p></td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <span>Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filtered.length)} of {filtered.length} invoices · 15 per page</span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={page===1} onClick={()=>setPage(value=>Math.max(1,value-1))} className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
          <span className="min-w-16 text-center tabular-nums">Page {page} of {pageCount}</span>
          <button type="button" disabled={page>=pageCount} onClick={()=>setPage(value=>Math.min(pageCount,value+1))} className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Next</button>
        </div>
      </div>
    </section>
  </main>;
}
