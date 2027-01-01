import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, Play, Scissors, Shirt, Trash2 } from "lucide-react";
import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import {
  completeMasterAssignment,
  createOrderAssignment,
  deleteMasterAssignment,
  getDesigns,
  getMasters,
  getOrders,
  getProductionOrder,
  linkDesignToOrder,
  resolveMediaUrl,
  startMasterAssignment,
} from "../services/api";
import type { Design, Master, Order, ProductionOrder } from "../types";
import { humanize } from "../utils/format";

export function ProductionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderId, setOrderId] = useState(searchParams.get("orderId") ?? "");
  const [production, setProduction] = useState<ProductionOrder | null>(null);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [masters, setMasters] = useState<Master[]>([]);
  const [selectedDesign, setSelectedDesign] = useState("");
  const [form, setForm] = useState({
    size: "",
    masterId: searchParams.get("masterId") ?? "",
    quantity: "",
    notes: "",
  });
  const [confirmState, setConfirmState] = useState<{
    type: "complete" | "remove";
    id: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadOrders() {
    try {
      const [o, d] = await Promise.all([getOrders(), getDesigns()]);
      setOrders(o.data);
      setDesigns(d.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load production data");
    }
  }

  async function loadOrder(id: string) {
    if (!id) {
      setProduction(null);
      return;
    }
    try {
      const p = (await getProductionOrder(id)).data;
      setProduction(p);
      if (p.shop?.id) setMasters((await getMasters(p.shop.id)).data);
      else setMasters([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load order production");
    }
  }

  useEffect(() => {
    void loadOrders();
  }, []);
  useEffect(() => {
    void loadOrder(orderId);
  }, [orderId]);

  const availableDesigns = useMemo(
    () =>
      production
        ? designs.filter(
            (d) =>
              (production.garmentMaster?.id
                ? d.garmentId === production.garmentMaster.id
                : d.garment === production.garment) &&
              !production.designs.some((x) => x.designId === d.id),
          )
        : [],
    [designs, production],
  );

  async function addDesign() {
    if (!orderId || !selectedDesign) return;
    setSaving(true);
    setError("");
    try {
      await linkDesignToOrder(orderId, selectedDesign);
      setSelectedDesign("");
      await loadOrder(orderId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to link design");
    } finally {
      setSaving(false);
    }
  }

  async function assignWithoutDesign() {
    if (!orderId || !form.size || !form.masterId || !form.quantity) return;
    setSaving(true);
    setError("");
    try {
      await createOrderAssignment(orderId, {
        masterId: form.masterId,
        size: form.size,
        quantity: Number(form.quantity),
        notes: form.notes || undefined,
      });
      setForm((f) => ({ ...f, quantity: "", notes: "" }));
      await loadOrder(orderId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to assign master");
    } finally {
      setSaving(false);
    }
  }

  async function start(id: string) {
    setSaving(true);
    setError("");
    try {
      await startMasterAssignment(id);
      await loadOrder(orderId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to start assignment");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmedAction() {
    if (!confirmState) return;
    setSaving(true);
    setError("");
    try {
      if (confirmState.type === "complete") {
        await completeMasterAssignment(confirmState.id);
      } else {
        await deleteMasterAssignment(confirmState.id);
      }
      setConfirmState(null);
      await loadOrder(orderId);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : confirmState.type === "complete"
            ? "Unable to complete assignment"
            : "Unable to remove assignment",
      );
      setConfirmState(null);
    } finally {
      setSaving(false);
    }
  }

  if (!orders.length && !error) return <LoadingState label="Loading production board…" />;

  return (
    <div className="mx-auto max-w-6xl space-y-5 crm-fade">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="crm-eyebrow">Production</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">
            Master assignments
          </h2>
          <p className="mt-1 text-sm text-[#5D7276]">
            Assign, start, complete, or split work by size across your tailoring masters.
          </p>
        </div>
        <button type="button" onClick={() => navigate("/orders")} className="crm-btn-primary h-10 px-5 text-xs sm:text-sm">
          Done
        </button>
      </div>

      {error && <ErrorState message={error} />}

      <section className="crm-card rounded-2xl p-5">
        <label className="text-xs font-semibold uppercase tracking-wider text-[#64787B]">
          Select order
        </label>
        <select
          value={orderId}
          onChange={(e) => setOrderId(e.target.value)}
          className="mt-2 h-11 w-full px-3 text-sm"
        >
          <option value="">Choose an order…</option>
          {orders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.orderNo} · {o.customer.name} · {humanize(o.garmentMaster?.name ?? o.garment)} ·{" "}
              {o.quantity} pcs
            </option>
          ))}
        </select>
      </section>

      {production && (
        <>
          <section className="crm-card rounded-2xl p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-semibold text-[#0F766E] tabular-nums">
                  {production.orderNo} · {production.shop?.name || "No branch"}
                </p>
                <h4 className="mt-1 text-xl font-bold text-[#132A2E]">{production.customer.name}</h4>
                <p className="text-sm text-[#5D7276]">{production.description}</p>
              </div>
              <div className="rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] px-5 py-3 text-center">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#738689]">
                  Total pieces
                </p>
                <p className="text-2xl font-bold text-[#132A2E] tabular-nums">
                  {production.quantity}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {production.sizeBreakdowns.map((s) => (
                <span
                  key={s.id}
                  className="rounded-full border border-[#E6E0D6] bg-[#FAF9F6] px-3 py-1 text-xs font-semibold text-[#132A2E] tabular-nums"
                >
                  {s.size}: {s.quantity}
                </span>
              ))}
            </div>
          </section>

          {production.designs.length > 0 && (
            <section className="crm-card rounded-2xl p-5">
              <h4 className="font-semibold text-[#132A2E]">Attached designs</h4>
              <p className="mt-0.5 text-xs text-[#64787B]">
                Reference designs for masters. Assignments are tracked below by size and quantity.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {production.designs.map((od) => {
                  const imgSrc = od.imagePath || od.design?.imagePath;
                  return (
                    <div
                      key={od.id}
                      className="overflow-hidden rounded-xl border border-[#E6E0D6]"
                    >
                      {imgSrc ? (
                        <img
                          src={resolveMediaUrl(imgSrc)}
                          alt={od.design?.name ?? od.designName ?? ""}
                          className="h-36 w-full bg-[#FAF9F6] object-contain"
                        />
                      ) : (
                        <div className="flex h-36 flex-col items-center justify-center gap-1 bg-[#E8F5F3] text-[#0F766E]/70">
                          <Shirt className="h-6 w-6" />
                          <span className="text-xs">No image</span>
                        </div>
                      )}
                      <div className="p-3">
                        <p className="text-sm font-semibold text-[#132A2E]">
                          {od.design?.name ?? od.designName ?? "Customer design"}
                        </p>
                        <p className="mt-0.5 text-xs text-[#64787B]">
                          {od.design?.designNo ?? "Order reference"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="crm-card rounded-2xl p-5">
            <h4 className="font-semibold text-[#132A2E]">Production assignments by size</h4>
            <p className="mt-0.5 text-xs text-[#64787B]">
              Assign masters using size and piece count even when no design photo is attached.
            </p>
            <div className="mt-4 space-y-3">
              {production.sizeBreakdowns.map((s) => {
                const rows = (production.masterAssignments ?? []).filter((a) => a.size === s.size);
                const assigned = rows.reduce((n, a) => n + a.quantity, 0);
                const remaining = s.quantity - assigned;
                const pct = s.quantity > 0 ? Math.min(100, Math.round((assigned / s.quantity) * 100)) : 0;
                return (
                  <div key={s.id} className="rounded-xl border border-[#E6E0D6] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#E8F5F3] text-[#0F766E]">
                          <Scissors className="h-3.5 w-3.5" />
                        </span>
                        <span className="font-bold text-[#132A2E]">{s.size}</span>
                        <span className="text-xs text-[#64787B] tabular-nums">
                          {s.quantity} required
                        </span>
                      </div>
                      <span
                        className={
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums " +
                          (remaining === 0
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-800")
                        }
                      >
                        {assigned} assigned · {remaining} remaining
                      </span>
                    </div>

                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[#EFEBE4]">
                      <div
                        className={`h-full rounded-full transition-all ${remaining === 0 ? "bg-emerald-600" : "bg-[#0F766E]"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {rows.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {rows.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-xl border border-[#EEE9E0] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-semibold text-[#132A2E]">{a.master.name}</span>
                                <span className="ml-2 text-xs text-[#64787B] tabular-nums">
                                  {a.quantity} pcs
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {!a.startedAt && !a.completedAt && (
                                  <button
                                    type="button"
                                    onClick={() => void start(a.id)}
                                    disabled={saving}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#E8F5F3] px-2.5 py-1 text-xs font-semibold text-[#0F766E] hover:bg-[#D5ECE8]"
                                  >
                                    <Play className="h-3 w-3" /> Start
                                  </button>
                                )}
                                {a.startedAt && !a.completedAt && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmState({ type: "complete", id: a.id })}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                                  >
                                    <Check className="h-3 w-3" /> Complete
                                  </button>
                                )}
                                {!a.startedAt && !a.completedAt && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmState({ type: "remove", id: a.id })}
                                    className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                  >
                                    <Trash2 className="h-3 w-3" /> Remove
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="mt-1 text-[11px] text-[#64787B]">
                              {a.completedAt
                                ? "Completed"
                                : a.startedAt
                                  ? "In progress — master is locked"
                                  : "Assigned, not started"}
                              {a.notes ? " · " + a.notes : ""}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {remaining > 0 && !["DELIVERED", "CANCELLED"].includes(production.status) && (
                      <div className="mt-3 grid gap-2 sm:grid-cols-4">
                        <select
                          value={form.size === s.size ? form.masterId : ""}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, size: s.size, masterId: e.target.value }))
                          }
                          className="h-10 px-3 text-sm"
                        >
                          <option value="">Master…</option>
                          {masters.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="1"
                          max={remaining}
                          value={form.size === s.size ? form.quantity : ""}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, size: s.size, quantity: e.target.value }))
                          }
                          placeholder={"Qty (max " + remaining + ")"}
                          className="h-10 px-3 text-sm tabular-nums"
                        />
                        <input
                          value={form.size === s.size ? form.notes : ""}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, size: s.size, notes: e.target.value }))
                          }
                          placeholder="Note (optional)"
                          className="h-10 px-3 text-sm"
                        />
                        <button
                          type="button"
                          disabled={
                            saving ||
                            form.size !== s.size ||
                            !form.masterId ||
                            !form.quantity ||
                            !production.shop
                          }
                          onClick={assignWithoutDesign}
                          className="crm-btn-primary h-10 px-3 text-xs"
                        >
                          Assign
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="crm-card rounded-2xl p-5">
            <h4 className="font-semibold text-[#132A2E]">Attach existing design</h4>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <select
                value={selectedDesign}
                onChange={(e) => setSelectedDesign(e.target.value)}
                className="h-10 flex-1 px-3 text-sm"
              >
                <option value="">Choose design from library…</option>
                {availableDesigns.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.designNo} · {d.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedDesign || saving}
                onClick={addDesign}
                className="crm-btn-primary h-10 px-4 text-xs"
              >
                Attach design
              </button>
            </div>
          </section>

          {!production.shop && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Assign a stitching branch to this order before assigning a master.
            </div>
          )}
          {["DELIVERED", "CANCELLED"].includes(production.status) && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              This order is completed/closed. Its master assignments are preserved as history.
            </div>
          )}
        </>
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        title={
          confirmState?.type === "complete"
            ? "Mark assignment as completed?"
            : "Remove master assignment?"
        }
        description={
          confirmState?.type === "complete"
            ? "This records the garment pieces as finished and unlocks the master for new work."
            : "This frees up the assigned garment quantity so it can be reassigned."
        }
        confirmLabel={confirmState?.type === "complete" ? "Mark completed" : "Remove assignment"}
        tone={confirmState?.type === "remove" ? "danger" : "primary"}
        busy={saving}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => void handleConfirmedAction()}
      />
    </div>
  );
}
