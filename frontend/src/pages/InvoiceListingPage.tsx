import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Clock, Download, FileText, Plus, Search } from "lucide-react";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { PaymentStatusBadge } from "../components/StatusBadge";
import { getBills } from "../services/api";
import type { Invoice } from "../types";
import { formatKwd } from "../utils/format";

type PaymentState = "PAID" | "PARTIAL" | "UNPAID";
type InvoiceRow = {
  invoice: Invoice;
  orderNo: string;
  paid: number;
  balance: number;
  paymentState: PaymentState;
};

const dateLabel = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function paymentFor(
  invoice: Invoice,
): Pick<InvoiceRow, "paid" | "balance" | "paymentState" | "orderNo"> {
  const linked = new Map<string, NonNullable<Invoice["order"]>>();
  if (invoice.order) linked.set(invoice.order.id, invoice.order);
  for (const line of invoice.lines) if (line.order) linked.set(line.order.id, line.order);
  const orders = [...linked.values()];
  const paid = orders.reduce((sum, order) => sum + order.paidAmountFils, 0);
  const balance = orders.reduce(
    (sum, order) => sum + Math.max(order.totalAmountFils - order.paidAmountFils, 0),
    0,
  );
  const paymentState: PaymentState =
    orders.length === 0 || orders.every((order) => order.paymentStatus === "UNPAID")
      ? "UNPAID"
      : orders.every((order) => order.paymentStatus === "PAID")
        ? "PAID"
        : "PARTIAL";
  const orderNo =
    invoice.order?.orderNo ?? invoice.lines.find((line) => line.orderNo)?.orderNo ?? "—";
  return { paid, balance, paymentState, orderNo };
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
    getBills()
      .then((result) => setInvoices(result.data))
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : "Unable to load invoices"),
      )
      .finally(() => setLoading(false));
  }, []);

  const rows = useMemo<InvoiceRow[]>(
    () => invoices.map((invoice) => ({ invoice, ...paymentFor(invoice) })),
    [invoices],
  );
  const shops = useMemo(
    () => [
      ...new Map(
        invoices.filter((invoice) => invoice.shop).map((invoice) => [invoice.shop!.id, invoice.shop!]),
      ).values(),
    ],
    [invoices],
  );
  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        const invoice = row.invoice;
        const term = query.trim().toLowerCase();
        const matchesQuery =
          !term ||
          [invoice.invoiceNo, invoice.customer?.name, row.orderNo, invoice.subject, invoice.modelNo].some(
            (value) => value?.toLowerCase().includes(term),
          );
        const date = new Date(invoice.issuedAt).toISOString().slice(0, 10);
        return (
          matchesQuery &&
          (status === "ALL" || row.paymentState === status) &&
          (shopId === "ALL" || invoice.shopId === shopId) &&
          (!fromDate || date >= fromDate) &&
          (!toDate || date <= toDate)
        );
      }),
    [rows, query, status, shopId, fromDate, toDate],
  );

  useEffect(() => {
    setPage(1);
  }, [query, status, shopId, fromDate, toDate]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const totals = useMemo(
    () => ({
      count: rows.length,
      paid: rows.filter((row) => row.paymentState === "PAID").length,
      partial: rows.filter((row) => row.paymentState === "PARTIAL").length,
      unpaid: rows.filter((row) => row.paymentState === "UNPAID").length,
    }),
    [rows],
  );

  function exportCsv() {
    const headers = [
      "Invoice No",
      "Shop",
      "Customer",
      "Order",
      "Invoice Date",
      "Invoice Total (KWD)",
      "Paid (KWD)",
      "Balance (KWD)",
      "Payment Status",
    ];
    const values = filtered.map((row) => [
      row.invoice.invoiceNo,
      row.invoice.shop?.name ?? "",
      row.invoice.customer?.name ?? "",
      row.orderNo,
      dateLabel(row.invoice.issuedAt),
      (row.invoice.totalFils / 1000).toFixed(3),
      (row.paid / 1000).toFixed(3),
      (row.balance / 1000).toFixed(3),
      row.paymentState,
    ]);
    const csv = [headers, ...values]
      .map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "tailoring-invoices.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <LoadingState label="Loading invoices…" />;

  const cards = [
    {
      label: "Total invoices",
      value: totals.count,
      detail: "All recorded invoices",
      icon: <FileText className="h-5 w-5" />,
      tone: "bg-[#E8F5F3] text-[#0F766E]",
      filter: "ALL",
    },
    {
      label: "Paid",
      value: totals.paid,
      detail: "Fully settled",
      icon: <CheckCircle2 className="h-5 w-5" />,
      tone: "bg-emerald-50 text-emerald-700",
      filter: "PAID",
    },
    {
      label: "Partially paid",
      value: totals.partial,
      detail: "Payment received",
      icon: <Clock className="h-5 w-5" />,
      tone: "bg-[#F8F2E8] text-[#8D6531]",
      filter: "PARTIAL",
    },
    {
      label: "Unpaid",
      value: totals.unpaid,
      detail: "Awaiting payment",
      icon: <AlertCircle className="h-5 w-5" />,
      tone: "bg-rose-50 text-rose-700",
      filter: "UNPAID",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 pb-8 crm-fade">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="crm-eyebrow">Finance / Billing</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">
            Invoices
          </h2>
          <p className="mt-1 text-sm text-[#5D7276]">
            Manage customer invoices, review payment progress, and access printable bills.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            disabled={!filtered.length}
            className="crm-btn-secondary h-10 px-3.5 text-xs sm:text-sm"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <Link to="/bills?new=1" className="crm-btn-primary h-10 px-4 text-xs sm:text-sm">
            <Plus className="h-4 w-4" />
            Create Invoice
          </Link>
        </div>
      </header>

      {error && <ErrorState message={error} />}

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((card) => {
          const selected = status === card.filter;
          return (
            <button
              key={card.label}
              type="button"
              aria-pressed={selected}
              onClick={() => setStatus(card.filter)}
              className={
                "crm-card w-full rounded-2xl p-4 text-left transition duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2 sm:p-5 " +
                (selected ? "!border-[#0F766E] ring-2 ring-[#0F766E]/15" : "")
              }
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#5D7276]">{card.label}</p>
                  <p className="mt-2 text-2xl font-bold tracking-tight text-[#132A2E] tabular-nums sm:text-3xl">
                    {card.value}
                  </p>
                </div>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.tone}`}>
                  {card.icon}
                </span>
              </div>
              <p className="mt-2.5 text-xs text-[#738689]">{card.detail}</p>
            </button>
          );
        })}
      </section>

      <section className="crm-card overflow-hidden rounded-2xl">
        <div className="border-b border-[#EEE9E0] bg-[#FAF9F6] p-4 sm:p-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-sm font-semibold text-[#132A2E]">Invoice history</h3>
            <p className="text-xs text-[#64787B] tabular-nums">
              Showing {filtered.length} of {rows.length} invoices
            </p>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_repeat(4,minmax(130px,1fr))]">
            <label className="relative block">
              <span className="sr-only">Search invoices</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#849598]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search invoice, customer, or order…"
                className="h-10 w-full bg-white pl-9 pr-3 text-sm"
              />
            </label>
            <select
              aria-label="Payment status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="h-10 bg-white px-3 text-sm"
            >
              <option value="ALL">All payment statuses</option>
              <option value="PAID">Paid</option>
              <option value="PARTIAL">Partially paid</option>
              <option value="UNPAID">Unpaid</option>
            </select>
            <select
              aria-label="Shop"
              value={shopId}
              onChange={(event) => setShopId(event.target.value)}
              className="h-10 bg-white px-3 text-sm"
            >
              <option value="ALL">All branches</option>
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name}
                </option>
              ))}
            </select>
            <div className="relative min-w-0">
              <input
                aria-label="From date"
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
                className={`date-filter-input h-10 w-full min-w-0 bg-white px-3 text-sm ${fromDate ? "has-value text-[#132A2E]" : "text-transparent"}`}
              />
              {!fromDate && (
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-[#849598]">
                  From date
                </span>
              )}
            </div>
            <div className="relative min-w-0">
              <input
                aria-label="To date"
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
                className={`date-filter-input h-10 w-full min-w-0 bg-white px-3 text-sm ${toDate ? "has-value text-[#132A2E]" : "text-transparent"}`}
              />
              {!toDate && (
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-[#849598]">
                  To date
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EEE9E0] text-[11px] uppercase tracking-[0.08em] text-[#64787B]">
                <th className="px-5 py-3.5 font-semibold">Invoice</th>
                <th className="px-4 py-3.5 font-semibold">Customer / Order</th>
                <th className="px-4 py-3.5 font-semibold">Branch</th>
                <th className="px-4 py-3.5 font-semibold">Date</th>
                <th className="px-4 py-3.5 text-right font-semibold">Total</th>
                <th className="px-4 py-3.5 text-right font-semibold">Paid</th>
                <th className="px-4 py-3.5 text-right font-semibold">Balance</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE4]">
              {pageRows.map((row) => (
                <tr key={row.invoice.id} className="transition hover:bg-[#E8F5F3]/30">
                  <td className="px-5 py-4">
                    <Link
                      to={`/bills/${row.invoice.id}`}
                      className="font-semibold text-[#0F766E] tabular-nums hover:underline"
                    >
                      {row.invoice.invoiceNo}
                    </Link>
                    <p className="mt-0.5 text-xs text-[#738689]">
                      {row.invoice.subject || row.invoice.modelNo || "Customer invoice"}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="font-medium text-[#132A2E]">{row.invoice.customer?.name ?? "—"}</p>
                    <p className="mt-0.5 text-xs text-[#738689] tabular-nums">
                      {row.orderNo === "—" ? "No linked order" : row.orderNo}
                    </p>
                  </td>
                  <td className="px-4 py-4 text-[#546B6E]">{row.invoice.shop?.name ?? "—"}</td>
                  <td className="px-4 py-4 whitespace-nowrap text-[#546B6E]">
                    {dateLabel(row.invoice.issuedAt)}
                  </td>
                  <td className="px-4 py-4 text-right font-semibold text-[#132A2E] tabular-nums">
                    {formatKwd(row.invoice.totalFils)}
                  </td>
                  <td className="px-4 py-4 text-right text-emerald-700 tabular-nums">
                    {formatKwd(row.paid)}
                  </td>
                  <td
                    className={`px-4 py-4 text-right font-semibold tabular-nums ${
                      row.balance > 0 ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {formatKwd(row.balance)}
                  </td>
                  <td className="px-4 py-4">
                    <PaymentStatusBadge status={row.paymentState} />
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1.5">
                      <Link
                        to={`/bills/${row.invoice.id}`}
                        className="crm-btn-secondary px-2.5 py-1.5 text-xs"
                      >
                        View
                      </Link>
                      <Link
                        to={`/bills?edit=${row.invoice.id}`}
                        className="crm-btn-secondary px-2.5 py-1.5 text-xs"
                      >
                        Edit
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={9} className="px-5 py-14 text-center">
                    <p className="font-semibold text-[#132A2E]">No invoices found</p>
                    <p className="mt-1 text-sm text-[#738689]">
                      Try changing your search or date filters.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-3 border-t border-[#EEE9E0] px-5 py-3 text-xs text-[#64787B] sm:flex-row sm:items-center sm:justify-between">
          <span className="tabular-nums">
            Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–
            {Math.min(page * pageSize, filtered.length)} of {filtered.length} invoices · 15 per page
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="crm-btn-secondary px-3 py-1.5 text-xs"
            >
              Previous
            </button>
            <span className="min-w-20 text-center font-medium text-[#132A2E] tabular-nums">
              Page {page} of {pageCount}
            </span>
            <button
              type="button"
              disabled={page >= pageCount}
              onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
              className="crm-btn-secondary px-3 py-1.5 text-xs"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
