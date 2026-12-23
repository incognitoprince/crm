import type { OrderStatus } from "../types";

export const formatKwd = (fils: number): string =>
  "KWD " + ((Number.isFinite(fils) ? fils : 0) / 1000).toFixed(3);

export const humanize = (value: string): string => {
  const clean = value.replaceAll("_", " ").trim().toLowerCase();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "";
};

export const cleanField = (value?: string | null): string => {
  const trimmed = value?.trim() ?? "";
  return trimmed && trimmed.toLowerCase() !== "not provided" ? trimmed : "";
};

export const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("en-KW", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));

export const getDueMeta = (
  deliveryDate?: string | null,
  status?: OrderStatus,
): { label: string; tone: "delayed" | "today" | "tomorrow" | "normal" | "done" } => {
  if (!deliveryDate) return { label: "Not set", tone: "normal" };
  const isDone = status === "DELIVERED" || status === "CANCELLED";
  if (isDone) return { label: formatDate(deliveryDate), tone: "done" };

  const target = new Date(deliveryDate);
  const today = new Date();
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const todayDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const diff = Math.round((targetDay - todayDay) / 86400000);

  if (diff < 0) return { label: `${Math.abs(diff)}d overdue`, tone: "delayed" };
  if (diff === 0) return { label: "Today", tone: "today" };
  if (diff === 1) return { label: "Tomorrow", tone: "tomorrow" };
  return { label: formatDate(deliveryDate), tone: "normal" };
};

export const getInitials = (name?: string | null): string => {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export const ORDER_STATUSES: OrderStatus[] = [
  "PENDING",
  "MEASUREMENT",
  "CUTTING",
  "STITCHING",
  "QUALITY_CHECK",
  "READY",
  "DELIVERED",
  "CANCELLED",
];

export const ACTIVE_STATUSES: OrderStatus[] = [
  "PENDING",
  "MEASUREMENT",
  "CUTTING",
  "STITCHING",
  "QUALITY_CHECK",
  "READY",
];

export const PIPELINE_STAGES: OrderStatus[] = [
  "PENDING",
  "MEASUREMENT",
  "CUTTING",
  "STITCHING",
  "QUALITY_CHECK",
  "READY",
  "DELIVERED",
];

export const STATUS_META: Record<
  OrderStatus,
  { label: string; dot: string; badge: string; bar: string }
> = {
  PENDING: {
    label: "Pending",
    dot: "#D97706",
    badge: "bg-amber-50 text-amber-800 ring-amber-600/20",
    bar: "bg-amber-500",
  },
  MEASUREMENT: {
    label: "Measurement",
    dot: "#0891B2",
    badge: "bg-cyan-50 text-cyan-800 ring-cyan-600/20",
    bar: "bg-cyan-600",
  },
  CUTTING: {
    label: "Cutting",
    dot: "#4F46E5",
    badge: "bg-indigo-50 text-indigo-800 ring-indigo-600/20",
    bar: "bg-indigo-500",
  },
  STITCHING: {
    label: "Stitching",
    dot: "#0F766E",
    badge: "bg-[#E8F5F3] text-[#0E5A54] ring-[#0F766E]/20",
    bar: "bg-[#0F766E]",
  },
  QUALITY_CHECK: {
    label: "Quality check",
    dot: "#EA580C",
    badge: "bg-orange-50 text-orange-800 ring-orange-600/20",
    bar: "bg-orange-500",
  },
  READY: {
    label: "Ready",
    dot: "#7C3AED",
    badge: "bg-violet-50 text-violet-800 ring-violet-600/20",
    bar: "bg-violet-600",
  },
  DELIVERED: {
    label: "Delivered",
    dot: "#059669",
    badge: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
    bar: "bg-emerald-600",
  },
  CANCELLED: {
    label: "Cancelled",
    dot: "#94A3B8",
    badge: "bg-slate-100 text-slate-600 ring-slate-400/25",
    bar: "bg-slate-400",
  },
};
