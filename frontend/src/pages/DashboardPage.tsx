import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Plus,
  RefreshCw,
  Shirt,
  Store,
  Wallet,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { DueBadge, OrderStatusBadge, PaymentStatusBadge } from "../components/StatusBadge";
import { getDashboardSummary, resolveMediaUrl } from "../services/api";
import type { DashboardSummary, OrderStatus } from "../types";
import { formatDate, formatKwd, getDueMeta, ORDER_STATUSES, STATUS_META } from "../utils/format";

/**
 * Isolated number count-up component so animation frames only update this
 * single text node instead of re-rendering the entire dashboard tree.
 */
function AnimatedValue({
  value,
  format,
  duration = 480,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }

    const from = prevRef.current;
    const delta = value - from;
    if (delta === 0) return;

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      // Fast ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + delta * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, duration]);

  return <>{format(display)}</>;
}

const formatInt = (n: number) => String(Math.round(n));

const ORDERED_STATUSES: OrderStatus[] = [
  "DELIVERED",
  "STITCHING",
  "PENDING",
  "READY",
  "QUALITY_CHECK",
  "MEASUREMENT",
  "CUTTING",
  "CANCELLED",
];

const RING_RADIUS = 50;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [hoveredStatus, setHoveredStatus] = useState<OrderStatus | null>(null);
  const [ringReady, setRingReady] = useState(false);
  const mountedRef = useRef(true);

  async function load(isManual = false) {
    setError("");
    if (isManual) setRefreshing(true);
    try {
      const result = (await getDashboardSummary()).data;
      if (!mountedRef.current) return;
      setData(result);
    } catch (e) {
      if (!mountedRef.current) return;
      setError(e instanceof Error ? e.message : "Unable to load dashboard");
    } finally {
      if (mountedRef.current && isManual) setRefreshing(false);
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    void load();
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Trigger smooth SVG donut draw on next frame once data arrives
  useEffect(() => {
    if (!data) return;
    setRingReady(false);
    const rafId = window.requestAnimationFrame(() => {
      if (mountedRef.current) setRingReady(true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [data]);

  const totalStatusOrders = useMemo(
    () => ORDER_STATUSES.reduce((total, key) => total + (data?.orderStatus[key] ?? 0), 0),
    [data],
  );

  const ringSegments = useMemo(() => {
    if (!data || totalStatusOrders === 0) return [];
    let accumulated = 0;
    return ORDERED_STATUSES.map((key) => {
      const count = data.orderStatus[key] ?? 0;
      const fraction = count / totalStatusOrders;
      const length = fraction * RING_CIRCUMFERENCE;
      const offset = -accumulated;
      accumulated += length;
      return { key, count, length, offset, color: STATUS_META[key].dot };
    }).filter((seg) => seg.count > 0);
  }, [data, totalStatusOrders]);

  const maxShopRevenue = useMemo(
    () => Math.max(...(data?.shops.map((s) => s.revenueFils) ?? []), 1),
    [data],
  );

  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-KW", {
        weekday: "long",
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(new Date()),
    [],
  );

  if (error && !data) return <ErrorState message={error} onRetry={() => void load(true)} />;
  if (!data) return <LoadingState label="Loading live dashboard…" />;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (user?.name ?? "Admin").split(" ")[0];

  const kpiCards = [
    {
      label: "Total orders",
      raw: data.orders,
      format: formatInt,
      sub: `${data.production} in production`,
      to: "/orders?scope=all",
      icon: <ClipboardList className="h-[18px] w-[18px]" />,
      tone: "bg-[#E8F5F3] text-[#0F766E]",
    },
    {
      label: "Collected (KWD)",
      raw: data.paidFils,
      format: formatKwd,
      sub: `of ${formatKwd(data.revenueFils)}`,
      to: "/payments",
      icon: <Wallet className="h-[18px] w-[18px]" />,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Pending orders",
      raw: data.pending,
      format: formatInt,
      sub: "Awaiting start",
      to: "/orders?status=PENDING",
      icon: <Clock className="h-[18px] w-[18px]" />,
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "Ready for pickup",
      raw: data.ready,
      format: formatInt,
      sub: `${data.quality} in QC`,
      to: "/orders?status=READY",
      icon: <CheckCircle2 className="h-[18px] w-[18px]" />,
      tone: "bg-violet-50 text-violet-700",
    },
    {
      label: "Delayed orders",
      raw: data.delayed,
      format: formatInt,
      sub: data.delayed > 0 ? "Needs attention" : "All on schedule",
      to: "/orders?scope=delayed",
      icon: <AlertCircle className="h-[18px] w-[18px]" />,
      tone: data.delayed > 0 ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Outstanding",
      raw: data.outstandingFils,
      format: formatKwd,
      sub: "Pending balance",
      to: "/payments?scope=outstanding",
      icon: <FileText className="h-[18px] w-[18px]" />,
      tone: "bg-[#F8F2E8] text-[#8D6531]",
    },
  ];

  const centerCount = hoveredStatus ? (data.orderStatus[hoveredStatus] ?? 0) : totalStatusOrders;
  const centerLabel = hoveredStatus ? STATUS_META[hoveredStatus].label : "Orders";

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Header */}
      <section className="dash-rise flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="crm-eyebrow">Owner Overview</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">
            {greeting}, {firstName}
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-[#5D7276]">
            <Calendar className="h-4 w-4 shrink-0 text-[#8D6531]" />
            <span>{todayLabel}</span>
            <span className="hidden text-[#B6B0A4] sm:inline">·</span>
            <span className="hidden items-center gap-2 sm:inline-flex">
              <span className="relative flex h-2 w-2">
                <span className="dash-live-pulse absolute inline-flex h-full w-full rounded-full bg-emerald-500" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
              </span>
              Live tailoring workload and KWD collections.
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            aria-label="Refresh dashboard"
            title="Refresh live data"
            className="crm-btn-secondary h-10 w-10 p-0 active:scale-95"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin text-[#0F766E]" : ""}`} />
          </button>
          <Link to="/bills" className="crm-btn-secondary h-10 px-4 text-xs active:scale-[0.98] sm:text-sm">
            <FileText className="h-4 w-4" />
            Invoices
          </Link>
          <Link
            to="/orders/new"
            className="crm-btn-primary h-10 px-4 text-xs active:scale-[0.98] sm:text-sm md:hidden"
          >
            <Plus className="h-4 w-4" />
            New Order
          </Link>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={() => void load(true)} />}

      {/* KPI Strip — fast staggered GPU entrance + isolated count-up numbers */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((card, index) => (
          <Link
            key={card.label}
            to={card.to}
            style={{ animationDelay: `${index * 35}ms` }}
            className="dash-rise crm-card group rounded-2xl p-4 transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:border-[#CFC5B5] hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/35"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium leading-snug text-[#5D7276]">{card.label}</p>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-110 ${card.tone}`}
              >
                {card.icon}
              </span>
            </div>
            <p className="mt-3 text-lg font-bold tracking-tight text-[#132A2E] tabular-nums sm:text-xl">
              <AnimatedValue value={card.raw} format={card.format} />
            </p>
            <p className="mt-1 text-xs text-[#738689]">{card.sub}</p>
          </Link>
        ))}
      </section>

      {/* Invoice Payment Status */}
      {data.invoiceSummary && (
        <section
          style={{ animationDelay: "100ms" }}
          className="dash-rise crm-card rounded-2xl p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#132A2E]">Invoice payment status</h3>
              <p className="mt-0.5 text-xs text-[#64787B]">
                Live Paid, Partially paid, and Unpaid invoice breakdown — click a card to filter Payments
              </p>
            </div>
            <Link
              to="/payments"
              className="group inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              Open Payments
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </Link>
          </div>

          {data.invoiceSummary.totalFils > 0 && (
            <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-[#EFEBE4]">
              {data.invoiceSummary.paidFils > 0 && (
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{
                    width: `${Math.max(2, Math.round((data.invoiceSummary.paidFils / data.invoiceSummary.totalFils) * 100))}%`,
                  }}
                  title={`Collected: ${formatKwd(data.invoiceSummary.paidFils)}`}
                />
              )}
              {data.invoiceSummary.balanceFils > 0 && (
                <div
                  className="h-full bg-rose-500 transition-all duration-300"
                  style={{
                    width: `${Math.max(2, Math.round((data.invoiceSummary.balanceFils / data.invoiceSummary.totalFils) * 100))}%`,
                  }}
                  title={`Pending: ${formatKwd(data.invoiceSummary.balanceFils)}`}
                />
              )}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/payments?status=PAID"
              className="rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] p-3.5 transition hover:border-emerald-400 hover:bg-emerald-50/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#5D7276]">Paid invoices</span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums">
                  {data.invoiceSummary.paidCount}
                </span>
              </div>
              <p className="mt-1.5 text-base font-bold text-emerald-700 tabular-nums">
                {formatKwd(data.invoiceSummary.paidFils)}
              </p>
            </Link>

            <Link
              to="/payments?status=PARTIAL"
              className="rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] p-3.5 transition hover:border-amber-400 hover:bg-amber-50/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#5D7276]">Partially paid</span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 tabular-nums">
                  {data.invoiceSummary.partialCount}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#64787B]">View partial balances →</p>
            </Link>

            <Link
              to="/payments?status=UNPAID"
              className="rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] p-3.5 transition hover:border-rose-400 hover:bg-rose-50/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#5D7276]">Unpaid invoices</span>
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800 tabular-nums">
                  {data.invoiceSummary.unpaidCount}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#64787B]">View unpaid invoices →</p>
            </Link>

            <Link
              to="/payments"
              className="rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] p-3.5 transition hover:border-[#0F766E]/40 hover:bg-[#E8F5F3]/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#5D7276]">Total pending balance</span>
                <span className="rounded-full bg-[#E8F5F3] px-2 py-0.5 text-[11px] font-bold text-[#0F766E] tabular-nums">
                  {data.invoiceSummary.totalFils > 0
                    ? `${Math.round((data.invoiceSummary.paidFils / data.invoiceSummary.totalFils) * 100)}%`
                    : "0%"}
                </span>
              </div>
              <p className="mt-1.5 text-base font-bold text-rose-700 tabular-nums">
                {formatKwd(data.invoiceSummary.balanceFils)}
              </p>
            </Link>
          </div>
        </section>
      )}

      {/* Analytics Row */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Branch Performance — GPU scaleX bar reveal */}
        <article
          style={{ animationDelay: "120ms" }}
          className="dash-rise crm-card rounded-2xl p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#132A2E]">Branch performance</h3>
              <p className="mt-0.5 text-xs text-[#64787B]">Orders and KWD revenue by branch</p>
            </div>
            <Link
              to="/shops"
              className="group inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </Link>
          </div>

          {data.shops.length ? (
            <div className="mt-4 space-y-3">
              {data.shops.map((shop, idx) => {
                const ratio = shop.revenueFils > 0 ? Math.max(0.04, shop.revenueFils / maxShopRevenue) : 0;
                return (
                  <Link
                    key={shop.id}
                    to="/orders"
                    className="-mx-2.5 block rounded-xl border border-transparent p-2.5 transition-colors duration-150 hover:border-[#E6E0D6] hover:bg-[#FAF9F6]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E8F5F3] text-[#0F766E]">
                          <Store className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#132A2E]">{shop.name}</p>
                          <p className="truncate text-[11px] text-[#738689]">
                            {shop.orders} orders · {shop.inProgress} active · {shop.completed} done
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-bold text-[#132A2E] tabular-nums">
                        {formatKwd(shop.revenueFils)}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EFEBE4]">
                      <div
                        className="dash-bar-grow h-full rounded-full bg-[#0F766E]"
                        style={{
                          width: `${ratio * 100}%`,
                          animationDelay: `${160 + idx * 55}ms`,
                        }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="mt-4">
              <EmptyState
                title="No active branches"
                description="Add your tailoring branches to compare workload and revenue."
                icon={<Store className="h-5 w-5" />}
              />
            </div>
          )}
        </article>

        {/* Interactive Animated SVG Production Pipeline Donut */}
        <article
          style={{ animationDelay: "160ms" }}
          className="dash-rise crm-card rounded-2xl p-5 lg:col-span-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#132A2E]">Production pipeline</h3>
              <p className="mt-0.5 text-xs text-[#64787B]">Hover or click a stage</p>
            </div>
            <Link to="/orders" className="text-xs font-semibold text-[#0F766E] hover:underline">
              Open
            </Link>
          </div>

          <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative h-32 w-32 shrink-0">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#EFEBE4"
                  strokeWidth="14"
                />
                {ringSegments.map((seg, idx) => {
                  const isHovered = hoveredStatus === seg.key;
                  const isDimmed = hoveredStatus !== null && !isHovered;
                  return (
                    <circle
                      key={seg.key}
                      cx="60"
                      cy="60"
                      r={RING_RADIUS}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={isHovered ? 18 : 14}
                      strokeDasharray={`${ringReady ? seg.length : 0} ${RING_CIRCUMFERENCE}`}
                      strokeDashoffset={seg.offset}
                      strokeLinecap="butt"
                      onMouseEnter={() => setHoveredStatus(seg.key)}
                      onMouseLeave={() => setHoveredStatus(null)}
                      style={{
                        opacity: isDimmed ? 0.35 : 1,
                        cursor: "pointer",
                        transition: `stroke-dasharray 520ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 35}ms, stroke-width 150ms ease, opacity 150ms ease`,
                      }}
                    />
                  );
                })}
              </svg>
              <div className="pointer-events-none absolute inset-[22%] flex flex-col items-center justify-center rounded-full bg-white text-center shadow-sm">
                <span className="text-2xl font-bold leading-none text-[#132A2E] tabular-nums">
                  {centerCount}
                </span>
                <span className="mt-1 max-w-[68px] truncate text-[10px] font-medium text-[#64787B]">
                  {centerLabel}
                </span>
              </div>
            </div>

            <div className="grid w-full min-w-0 grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-1">
              {ORDERED_STATUSES.map((key) => {
                const isHovered = hoveredStatus === key;
                return (
                  <Link
                    key={key}
                    to={`/orders?status=${key}`}
                    onMouseEnter={() => setHoveredStatus(key)}
                    onMouseLeave={() => setHoveredStatus(null)}
                    className={
                      "flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors duration-150 " +
                      (isHovered ? "bg-[#E8F5F3]/75" : "hover:bg-[#FAF9F6]")
                    }
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full transition-transform duration-150 ${
                          isHovered ? "scale-125" : ""
                        }`}
                        style={{ backgroundColor: STATUS_META[key].dot }}
                      />
                      <span
                        className={`truncate ${
                          isHovered ? "font-semibold text-[#132A2E]" : "text-[#465B5E]"
                        }`}
                      >
                        {STATUS_META[key].label}
                      </span>
                    </span>
                    <span className="font-semibold text-[#132A2E] tabular-nums">
                      {data.orderStatus[key] ?? 0}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </article>

        {/* Recent Activity */}
        <article
          style={{ animationDelay: "200ms" }}
          className="dash-rise crm-card rounded-2xl p-5 lg:col-span-3"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#132A2E]">Recent activity</h3>
              <p className="mt-0.5 text-xs text-[#64787B]">Latest order updates</p>
            </div>
            <Link to="/orders" className="text-xs font-semibold text-[#0F766E] hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-3 max-h-[280px] space-y-1 overflow-y-auto pr-1">
            {data.activity.slice(0, 5).map((item) => (
              <Link
                key={item.id}
                to={`/orders/${item.orderId}`}
                className="flex items-start gap-2.5 rounded-xl p-2 transition-colors duration-150 hover:bg-[#FAF9F6]"
              >
                <span
                  className={
                    "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg " +
                    (item.type === "ORDER_CREATED"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-[#E8F5F3] text-[#0F766E]")
                  }
                >
                  {item.type === "ORDER_CREATED" ? (
                    <Plus className="h-3.5 w-3.5" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-[#132A2E]">
                    {item.type === "ORDER_CREATED" ? "New order created" : "Order updated"}
                  </span>
                  <span className="block truncate text-[11px] text-[#5D7276]">
                    {item.orderNo} · {item.customerName}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[#849598]">
                    {formatDate(item.timestamp)}
                  </span>
                </span>
              </Link>
            ))}
            {!data.activity.length && (
              <p className="py-10 text-center text-xs text-[#738689]">No recent activity yet.</p>
            )}
          </div>
        </article>
      </section>

      {/* Upcoming Deliveries & Pending Payments */}
      <section className="grid gap-4 lg:grid-cols-12">
        <article
          style={{ animationDelay: "220ms" }}
          className="dash-rise crm-card overflow-hidden rounded-2xl p-5 lg:col-span-7"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#132A2E]">Upcoming deliveries</h3>
              <p className="mt-0.5 text-xs text-[#64787B]">Next scheduled customer pickups</p>
            </div>
            <Link to="/orders" className="text-xs font-semibold text-[#0F766E] hover:underline">
              View all
            </Link>
          </div>
          <div className="-mx-5 mt-4 overflow-x-auto px-5">
            <table className="w-full min-w-[540px] text-sm">
              <thead>
                <tr className="border-b border-[#EEE9E0] bg-transparent text-left text-xs text-[#64787B]">
                  <th className="bg-transparent pb-2.5 font-semibold">Order</th>
                  <th className="bg-transparent pb-2.5 font-semibold">Customer</th>
                  <th className="bg-transparent pb-2.5 font-semibold">Garment</th>
                  <th className="bg-transparent pb-2.5 font-semibold">Due</th>
                  <th className="bg-transparent pb-2.5 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {data.upcomingDeliveries.map((order) => {
                  const due = getDueMeta(order.deliveryDate, order.status);
                  return (
                    <tr
                      key={order.id}
                      className="transition-colors duration-150 hover:bg-[#FAF9F6]"
                    >
                      <td className="py-3">
                        <Link
                          to={`/orders/${order.id}`}
                          className="font-semibold text-[#0F766E] tabular-nums hover:underline"
                        >
                          {order.orderNo}
                        </Link>
                      </td>
                      <td className="py-3 font-medium text-[#132A2E]">{order.customerName}</td>
                      <td className="py-3 text-[#546B6E]">{order.garment}</td>
                      <td className="py-3">
                        <DueBadge label={due.label} tone={due.tone} />
                      </td>
                      <td className="py-3 text-right">
                        <OrderStatusBadge status={order.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!data.upcomingDeliveries.length && (
              <p className="py-10 text-center text-sm text-[#738689]">
                No upcoming deliveries scheduled.
              </p>
            )}
          </div>
        </article>

        <article
          style={{ animationDelay: "250ms" }}
          className="dash-rise crm-card rounded-2xl p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#132A2E]">
                {data.invoiceSummary ? "Pending invoices" : "Pending payments"}
              </h3>
              <p className="mt-0.5 text-xs text-[#64787B]">
                {data.invoiceSummary
                  ? "Unpaid & partially paid invoices"
                  : "Orders with open KWD balance"}
              </p>
            </div>
            <span className="text-sm font-bold text-rose-700 tabular-nums">
              {formatKwd(data.invoiceSummary ? data.invoiceSummary.balanceFils : data.outstandingFils)}
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {data.invoiceSummary ? (
              data.invoiceSummary.pendingInvoices.length ? (
                data.invoiceSummary.pendingInvoices.map((inv, idx) => {
                  const pct =
                    inv.totalFils > 0
                      ? Math.min(100, Math.round((inv.paidAmountFils / inv.totalFils) * 100))
                      : 0;
                  return (
                    <div
                      key={inv.id}
                      className="rounded-xl border border-[#EEE9E0] p-3.5 transition-colors duration-150 hover:border-[#D6CEC1] hover:bg-[#FAF9F6]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-[#132A2E]">
                              {inv.customerName}
                            </p>
                            <PaymentStatusBadge status={inv.paymentStatus} />
                          </div>
                          <p className="mt-0.5 text-xs text-[#64787B] tabular-nums">
                            {inv.invoiceNo}
                            {inv.orderNo ? ` · ${inv.orderNo}` : " · Manual"}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold text-rose-700 tabular-nums">
                            {formatKwd(inv.balanceFils)}
                          </p>
                          <p className="text-[11px] text-[#738689] tabular-nums">
                            of {formatKwd(inv.totalFils)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFEBE4]">
                          <div
                            className="dash-bar-grow h-full rounded-full bg-emerald-600"
                            style={{
                              width: `${pct}%`,
                              animationDelay: `${260 + idx * 45}ms`,
                            }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-[#64787B] tabular-nums">
                          {pct}% paid
                        </span>
                        <Link
                          to={`/payments?invoiceId=${inv.id}`}
                          className="text-xs font-semibold text-[#0F766E] hover:underline"
                        >
                          Pay
                        </Link>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-6">
                  <EmptyState
                    title="All invoices settled"
                    description="There are no unpaid or partially paid invoices right now."
                    icon={<CheckCircle2 className="h-5 w-5" />}
                  />
                </div>
              )
            ) : (
              <>
                {data.pendingPayments.map((payment, idx) => {
                  const pct =
                    payment.totalAmountFils > 0
                      ? Math.min(100, Math.round((payment.paidAmountFils / payment.totalAmountFils) * 100))
                      : 0;
                  return (
                    <div
                      key={payment.id}
                      className="rounded-xl border border-[#EEE9E0] p-3.5 transition-colors duration-150 hover:border-[#D6CEC1] hover:bg-[#FAF9F6]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#132A2E]">
                            {payment.customerName}
                          </p>
                          <p className="text-xs text-[#64787B] tabular-nums">{payment.orderNo}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold text-rose-700 tabular-nums">
                            {formatKwd(payment.outstandingFils)}
                          </p>
                          <p className="text-[11px] text-[#738689] tabular-nums">
                            of {formatKwd(payment.totalAmountFils)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFEBE4]">
                          <div
                            className="dash-bar-grow h-full rounded-full bg-emerald-600"
                            style={{
                              width: `${pct}%`,
                              animationDelay: `${260 + idx * 45}ms`,
                            }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-[#64787B] tabular-nums">
                          {pct}% paid
                        </span>
                        <Link
                          to={`/payments?orderId=${payment.id}`}
                          className="text-xs font-semibold text-[#0F766E] hover:underline"
                        >
                          Record
                        </Link>
                      </div>
                    </div>
                  );
                })}
                {!data.pendingPayments.length && (
                  <div className="py-6">
                    <EmptyState
                      title="All payments settled"
                      description="There are no outstanding balances across active orders."
                      icon={<CheckCircle2 className="h-5 w-5" />}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </article>
      </section>

      {/* Top Designs */}
      <section
        style={{ animationDelay: "280ms" }}
        className="dash-rise crm-card rounded-2xl p-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#132A2E]">Top reusable designs</h3>
            <p className="mt-0.5 text-xs text-[#64787B]">
              Most frequently attached customer designs
            </p>
          </div>
          <Link to="/designs" className="text-xs font-semibold text-[#0F766E] hover:underline">
            View library
          </Link>
        </div>

        {data.topDesigns.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
            {data.topDesigns.map((design) => (
              <Link
                key={design.id}
                to="/designs"
                className="group overflow-hidden rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:border-[#CFC5B5] hover:shadow-md"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#E8F5F3]">
                  {design.imagePath ? (
                    <img
                      src={resolveMediaUrl(design.imagePath)}
                      alt={design.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-1 text-[#0F766E]/75">
                      <Shirt className="h-7 w-7 transition-transform duration-200 group-hover:scale-110" />
                      <span className="text-[11px] font-medium">{design.garment}</span>
                    </div>
                  )}
                </div>
                <div className="bg-white p-3">
                  <p className="truncate text-[11px] font-medium text-[#738689] tabular-nums">
                    {design.designNo}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-[#132A2E]">
                    {design.name || design.designNo}
                  </p>
                  <p className="mt-1 text-xs text-[#64787B] tabular-nums">
                    {design.orders} order{design.orders === 1 ? "" : "s"} · {design.garment}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-[#738689]">
            Design usage will appear here as orders are linked to designs.
          </p>
        )}
      </section>
    </div>
  );
}
