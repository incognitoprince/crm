import type { OrderStatus } from "../types";
import { STATUS_META } from "../utils/format";

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.badge}`}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: meta.dot }} />
      {meta.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: "PAID" | "PARTIAL" | "UNPAID" }) {
  const styles = {
    PAID: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    PARTIAL: "bg-amber-50 text-amber-800 ring-amber-600/20",
    UNPAID: "bg-rose-50 text-rose-700 ring-rose-600/20",
  };
  const labels = {
    PAID: "Paid",
    PARTIAL: "Partially paid",
    UNPAID: "Unpaid",
  };
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function DueBadge({
  label,
  tone,
}: {
  label: string;
  tone: "delayed" | "today" | "tomorrow" | "normal" | "done";
}) {
  const styles = {
    delayed: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15",
    today: "bg-[#F8F2E8] text-[#8D6531] ring-1 ring-inset ring-[#C2955B]/30",
    tomorrow: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/15",
    normal: "bg-[#FAF9F6] text-[#546B6E]",
    done: "bg-emerald-50/70 text-emerald-700",
  };
  return (
    <span className={`inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${styles[tone]}`}>
      {label}
    </span>
  );
}
