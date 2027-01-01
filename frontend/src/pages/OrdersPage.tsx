import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardList, Columns3, Plus, Search, Table2 } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { DueBadge, OrderStatusBadge } from "../components/StatusBadge";
import { getOrders, getShops, updateOrderStatus } from "../services/api";
import type { Order, OrderStatus, Shop } from "../types";
import {
  ACTIVE_STATUSES,
  cleanField,
  formatDate,
  formatKwd,
  getDueMeta,
  humanize,
  ORDER_STATUSES,
  STATUS_META,
} from "../utils/format";

const isDelayed = (order: Order) =>
  Boolean(
    order.deliveryDate &&
      new Date(order.deliveryDate).getTime() < Date.now() &&
      !["DELIVERED", "CANCELLED"].includes(order.status),
  );

const BOARD_STAGES: OrderStatus[] = [
  "PENDING",
  "MEASUREMENT",
  "CUTTING",
  "STITCHING",
  "QUALITY_CHECK",
  "READY",
];

export function OrdersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get("status") ?? "";
  const scopeFilter = searchParams.get("scope") ?? "in-progress";
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [shopFilter, setShopFilter] = useState("");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "board">("table");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    return getOrders()
      .then((response) => {
        setOrders(response.data);
        setError("");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Unable to load orders"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    void load();
    getShops()
      .then((response) => setShops(response.data))
      .catch((e) => setError(e instanceof Error ? e.message : "Unable to load shops"));
  }, []);

  const counts = useMemo(
    () => ({
      all: orders.length,
      inProgress: orders.filter((order) => ACTIVE_STATUSES.includes(order.status)).length,
      pending: orders.filter((order) => order.status === "PENDING").length,
      ready: orders.filter((order) => order.status === "READY").length,
      delayed: orders.filter(isDelayed).length,
      delivered: orders.filter((order) => order.status === "DELIVERED").length,
    }),
    [orders],
  );

  const matchesSearchAndShop = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return orders.filter((order) => {
      const matchesShop = !shopFilter || order.shop?.id === shopFilter;
      const matchesSearch =
        !query ||
        [
          order.orderNo,
          order.customer.name,
          order.customer.phone,
          order.garmentMaster?.name ?? order.garment,
          order.shop?.name ?? "",
        ].some((value) => (value ?? "").toLocaleLowerCase().includes(query));
      return matchesShop && matchesSearch;
    });
  }, [orders, shopFilter, search]);

  const visibleOrders = useMemo(
    () =>
      matchesSearchAndShop.filter((order) => {
        if (statusFilter) return order.status === statusFilter;
        if (scopeFilter === "delayed") return isDelayed(order);
        if (scopeFilter === "all") return true;
        return ACTIVE_STATUSES.includes(order.status);
      }),
    [matchesSearchAndShop, statusFilter, scopeFilter],
  );

  function applyQuickFilter(scope: string, status = "") {
    const next = new URLSearchParams(searchParams);
    next.delete("status");
    next.delete("scope");
    if (status) next.set("status", status);
    else if (scope === "all" || scope === "delayed") next.set("scope", scope);
    setSearchParams(next);
  }

  async function change(id: string, status: OrderStatus) {
    try {
      await updateOrderStatus(id, status);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update order");
    }
  }

  if (loading && !orders.length) return <LoadingState label="Loading orders…" />;
  if (error && !orders.length) return <ErrorState message={error} onRetry={() => void load()} />;

  const quickFilters = [
    { key: "all", title: "All orders", count: counts.all, scope: "all", status: "", tone: "bg-[#E8F5F3] text-[#0F766E]" },
    { key: "in-progress", title: "Active", count: counts.inProgress, scope: "in-progress", status: "", tone: "bg-[#F8F2E8] text-[#8D6531]" },
    { key: "pending", title: "Pending", count: counts.pending, scope: "", status: "PENDING", tone: "bg-amber-50 text-amber-800" },
    { key: "ready", title: "Ready pickup", count: counts.ready, scope: "", status: "READY", tone: "bg-violet-50 text-violet-700" },
    { key: "delayed", title: "Delayed", count: counts.delayed, scope: "delayed", status: "", tone: "bg-rose-50 text-rose-700" },
    { key: "delivered", title: "Delivered", count: counts.delivered, scope: "", status: "DELIVERED", tone: "bg-emerald-50 text-emerald-700" },
  ];
  const selectedQuickFilter = statusFilter || scopeFilter;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 crm-fade">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="crm-eyebrow">Workflow</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">Orders</h2>
          <p className="mt-1 text-sm text-[#5D7276]">
            Track garments across every stage from measurement to final delivery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E6E0D6] bg-white p-0.5 shadow-sm">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-pressed={viewMode === "table"}
              className={
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition " +
                (viewMode === "table"
                  ? "bg-[#0F766E] text-white shadow-sm"
                  : "text-[#546B6E] hover:text-[#132A2E]")
              }
            >
              <Table2 className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode("board")}
              aria-pressed={viewMode === "board"}
              className={
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition " +
                (viewMode === "board"
                  ? "bg-[#0F766E] text-white shadow-sm"
                  : "text-[#546B6E] hover:text-[#132A2E]")
              }
            >
              <Columns3 className="h-3.5 w-3.5" />
              Pipeline Board
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate("/orders/new")}
            className="crm-btn-primary h-10 px-4 text-xs sm:text-sm md:hidden"
          >
            <Plus className="h-4 w-4" />
            New Order
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {/* Quick Filter Cards */}
      <section aria-label="Order quick filters" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {quickFilters.map((filter) => {
          const active = filter.status
            ? statusFilter === filter.status
            : selectedQuickFilter === filter.scope;
          return (
            <button
              key={filter.key}
              type="button"
              onClick={() => {
                setViewMode("table");
                applyQuickFilter(filter.scope, filter.status);
              }}
              aria-pressed={active}
              className={
                "crm-card rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md " +
                (active ? "!border-[#0F766E] ring-2 ring-[#0F766E]/15" : "")
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#5D7276]">{filter.title}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${filter.tone}`}>
                  {filter.count}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Filter Bar */}
      <section className="crm-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-[#EEE9E0] bg-[#FAF9F6] p-3.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#849598]" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search order, customer, phone, garment…"
              aria-label="Search orders"
              className="h-10 w-full bg-white pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={shopFilter}
            onChange={(event) => setShopFilter(event.target.value)}
            aria-label="Filter by shop"
            className="h-10 bg-white px-3 text-sm sm:w-48"
          >
            <option value="">All branches</option>
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.name}
              </option>
            ))}
          </select>
          {viewMode === "table" && (
            <select
              value={statusFilter}
              onChange={(event) => applyQuickFilter("", event.target.value)}
              aria-label="Filter by order status"
              className="h-10 bg-white px-3 text-sm sm:w-48"
            >
              <option value="">All workflow statuses</option>
              {ORDER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {humanize(status)}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => {
              setShopFilter("");
              setSearch("");
              applyQuickFilter("all");
            }}
            className="crm-btn-secondary h-10 shrink-0 px-3.5 text-xs"
          >
            Clear filters
          </button>
        </div>

        {viewMode === "table" ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-sm">
                <thead>
                  <tr className="border-b border-[#EEE9E0] text-left text-[11px] uppercase tracking-[0.08em] text-[#64787B]">
                    <th className="px-5 py-3.5 font-semibold">Order</th>
                    <th className="px-4 py-3.5 font-semibold">Customer</th>
                    <th className="px-4 py-3.5 font-semibold">Branch</th>
                    <th className="px-4 py-3.5 font-semibold">Garment</th>
                    <th className="px-4 py-3.5 font-semibold text-center">Qty</th>
                    <th className="px-4 py-3.5 font-semibold">Delivery</th>
                    {user?.role === "ADMIN" && (
                      <th className="px-4 py-3.5 font-semibold text-right">Amount</th>
                    )}
                    <th className="px-5 py-3.5 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {visibleOrders.map((order) => {
                    const phone = cleanField(order.customer.phone);
                    const due = getDueMeta(order.deliveryDate, order.status);
                    return (
                      <tr
                        key={order.id}
                        onClick={() => navigate("/orders/" + order.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") navigate("/orders/" + order.id);
                        }}
                        role="button"
                        tabIndex={0}
                        className="cursor-pointer transition hover:bg-[#E8F5F3]/35"
                      >
                        <td className="px-5 py-3.5">
                          <span className="font-semibold text-[#0F766E] tabular-nums">
                            {order.orderNo}
                          </span>
                          <p className="mt-0.5 text-xs text-[#849598]">{formatDate(order.orderDate)}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-medium text-[#132A2E]">{order.customer.name}</span>
                          {phone && <p className="mt-0.5 text-xs text-[#64787B] tabular-nums">{phone}</p>}
                        </td>
                        <td className="px-4 py-3.5 text-[#546B6E]">{order.shop?.name ?? "—"}</td>
                        <td className="px-4 py-3.5 text-[#546B6E]">
                          {order.garmentMaster?.name ?? humanize(order.garment)}
                        </td>
                        <td className="px-4 py-3.5 text-center font-semibold text-[#132A2E] tabular-nums">
                          {order.quantity}
                        </td>
                        <td className="px-4 py-3.5">
                          <DueBadge label={due.label} tone={due.tone} />
                        </td>
                        {user?.role === "ADMIN" && (
                          <td className="px-4 py-3.5 text-right font-semibold text-[#132A2E] tabular-nums">
                            {formatKwd(order.totalAmountFils)}
                          </td>
                        )}
                        <td className="px-5 py-3.5 text-right" onClick={(event) => event.stopPropagation()}>
                          <select
                            value={order.status}
                            onChange={(event) => void change(order.id, event.target.value as OrderStatus)}
                            className={`h-8 rounded-full border-0 px-3 text-xs font-semibold ring-1 ring-inset ${STATUS_META[order.status].badge}`}
                            aria-label={"Status for " + order.orderNo}
                          >
                            {ORDER_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {STATUS_META[status].label}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                  {!visibleOrders.length && (
                    <tr>
                      <td colSpan={user?.role === "ADMIN" ? 8 : 7} className="p-6">
                        <EmptyState
                          title="No matching orders"
                          description="Adjust your filters or create a new customer order to get started."
                          icon={<ClipboardList className="h-5 w-5" />}
                          action={
                            <button
                              type="button"
                              onClick={() => navigate("/orders/new")}
                              className="crm-btn-primary px-4 py-2 text-xs"
                            >
                              <Plus className="h-3.5 w-3.5" /> New order
                            </button>
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEE9E0] px-5 py-3 text-xs text-[#738689]">
              <span>
                Showing {visibleOrders.length} of {orders.length} orders
              </span>
              <span>Click any row to open order details &amp; design attachments</span>
            </div>
          </>
        ) : (
          <div className="grid gap-3.5 bg-[#FAF9F6] p-4 md:grid-cols-2 xl:grid-cols-3">
            {BOARD_STAGES.map((stage) => {
              const stageOrders = matchesSearchAndShop.filter((order) => order.status === stage);
              const meta = STATUS_META[stage];
              return (
                <div
                  key={stage}
                  className="flex flex-col gap-2.5 rounded-2xl border border-[#E6E0D6] bg-[#F4F1EA]/70 p-3"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="flex items-center gap-2 text-xs font-bold text-[#132A2E]">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.dot }} />
                      {meta.label}
                    </span>
                    <span className="rounded-full border border-[#E6E0D6] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#546B6E] tabular-nums">
                      {stageOrders.length}
                    </span>
                  </div>

                  {stageOrders.length ? (
                    stageOrders.map((order) => {
                      const due = getDueMeta(order.deliveryDate, order.status);
                      return (
                        <button
                          key={order.id}
                          type="button"
                          onClick={() => navigate("/orders/" + order.id)}
                          className="w-full rounded-xl border border-[#E6E0D6] bg-white p-3.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#0F766E]/40 hover:shadow-md"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#0F766E] tabular-nums">
                              {order.orderNo}
                            </span>
                            <DueBadge label={due.label} tone={due.tone} />
                          </div>
                          <p className="mt-1.5 text-sm font-semibold text-[#132A2E]">
                            {order.customer.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#5D7276]">
                            {order.garmentMaster?.name ?? humanize(order.garment)} · {order.quantity} pcs
                          </p>
                          <div className="mt-3 flex items-center justify-between border-t border-[#F0ECE4] pt-2.5 text-xs">
                            <span className="truncate text-[#738689]">{order.shop?.name ?? "Unassigned"}</span>
                            {user?.role === "ADMIN" ? (
                              <span className="font-bold text-[#132A2E] tabular-nums">
                                {formatKwd(order.totalAmountFils)}
                              </span>
                            ) : (
                              <OrderStatusBadge status={order.status} />
                            )}
                          </div>
                        </button>
                      );
                    })
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#D6CEC1] px-4 py-6 text-center text-xs text-[#849598]">
                      No orders in {meta.label.toLowerCase()}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
