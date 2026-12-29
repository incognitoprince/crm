import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Phone, Plus, Scissors, UserCheck } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { createMaster, getMasters, getShops, updateMaster } from "../services/api";
import type { Master, Shop } from "../types";
import { getInitials } from "../utils/format";

export function MastersPage() {
  const navigate = useNavigate();
  const [masters, setMasters] = useState<Master[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [show, setShow] = useState(false);
  const [selected, setSelected] = useState<Master | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [shopId, setShopId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const [m, s] = await Promise.all([getMasters(), getShops()]);
      setMasters(m.data);
      setShops(s.data);
      if (!shopId && s.data[0]) setShopId(s.data[0].id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load masters");
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await createMaster({ name, phone: phone || undefined, shopId });
      setName("");
      setPhone("");
      setShow(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create master");
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit() {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      await updateMaster(selected.id, { name, phone: phone || null, shopId });
      setSelected(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update master");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(master: Master) {
    try {
      await updateMaster(master.id, { active: false });
      if (selected?.id === master.id) setSelected(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update master");
    }
  }

  function openMaster(master: Master) {
    setSelected(master);
    setName(master.name);
    setPhone(master.phone ?? "");
    setShopId(master.shopId);
  }

  if (!shops.length && !error) return <LoadingState label="Loading master workspace…" />;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 crm-fade">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="crm-eyebrow">Production Team</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">
            Masters
          </h2>
          <p className="mt-1 text-sm text-[#5D7276]">
            Select any master to edit details or inspect active and completed tailoring assignments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className={show ? "crm-btn-secondary h-10 px-4 text-xs sm:text-sm" : "crm-btn-primary h-10 px-4 text-xs sm:text-sm"}
        >
          {show ? (
            "Close form"
          ) : (
            <>
              <Plus className="h-4 w-4" /> Add master
            </>
          )}
        </button>
      </div>

      {error && <ErrorState message={error} />}

      {show && (
        <form onSubmit={submit} className="crm-card grid gap-3 rounded-2xl p-5 md:grid-cols-4">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Master name"
            className="h-10 px-3 text-sm"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone (optional)"
            className="h-10 px-3 text-sm"
          />
          <select
            required
            value={shopId}
            onChange={(e) => setShopId(e.target.value)}
            className="h-10 px-3 text-sm"
          >
            {shops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.area}
              </option>
            ))}
          </select>
          <button disabled={saving} className="crm-btn-primary h-10 px-4 text-sm">
            {saving ? "Saving…" : "Save master"}
          </button>
        </form>
      )}

      {selected && (
        <section className="crm-card rounded-2xl border-[#0F766E]/35 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="crm-eyebrow">Master details</p>
              <h4 className="mt-1 text-xl font-bold text-[#132A2E]">{selected.name}</h4>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-xs font-semibold text-[#64787B] hover:underline"
            >
              Close
            </button>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <input value={name} onChange={(e) => setName(e.target.value)} className="h-10 px-3 text-sm" />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone"
              className="h-10 px-3 text-sm"
            />
            <select
              value={shopId}
              onChange={(e) => setShopId(e.target.value)}
              className="h-10 px-3 text-sm"
            >
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.area}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button type="button" disabled={saving} onClick={saveEdit} className="crm-btn-primary px-4 py-2 text-xs">
                Save changes
              </button>
              <button
                type="button"
                onClick={() => navigate("/production?masterId=" + selected.id)}
                className="crm-btn-secondary px-4 py-2 text-xs"
              >
                <Scissors className="h-3.5 w-3.5" /> Assign work
              </button>
            </div>
            <button
              type="button"
              onClick={() => toggle(selected)}
              className="text-xs font-semibold text-rose-700 hover:underline"
            >
              Deactivate master
            </button>
          </div>

          <div className="mt-5 border-t border-[#EEE9E0] pt-4">
            <h5 className="text-sm font-semibold text-[#132A2E]">Current work</h5>
            {selected.currentAssignments?.length ? (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {selected.currentAssignments.map((a) => (
                  <div key={a.id} className="rounded-xl border border-[#EEE9E0] bg-[#FAF9F6] p-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-[#0F766E] tabular-nums">
                        {a.order?.orderNo ?? a.orderDesign?.order?.orderNo}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-[#546B6E] tabular-nums">
                        {a.size} · {a.quantity} pcs
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-[#132A2E]">
                      {a.order?.customer?.name ?? a.orderDesign?.order?.customer?.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64787B]">
                      {a.orderDesign?.design?.name ?? a.orderDesign?.designName ?? "Customer design"}
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-[#8D6531]">
                      {a.startedAt ? "Work started" : "Not started"}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#738689]">No current work assigned.</p>
            )}
          </div>

          <div className="mt-5 border-t border-[#EEE9E0] pt-4">
            <h5 className="text-sm font-semibold text-[#132A2E]">Completed work</h5>
            {selected.completedAssignments?.length ? (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {selected.completedAssignments.map((a) => (
                  <div key={a.id} className="rounded-xl border border-[#EEE9E0] bg-[#FAF9F6] p-3.5 opacity-85">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-[#132A2E] tabular-nums">
                        {a.orderDesign?.order?.orderNo}
                      </span>
                      <span className="text-xs text-[#64787B] tabular-nums">
                        {a.size} · {a.quantity} pcs
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#465B5E]">
                      {a.orderDesign?.order?.customer?.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[#738689]">
                      {a.orderDesign?.design?.name ?? a.orderDesign?.designName ?? "Customer design"}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                      {a.completedAt ? "Completed" : "Order closed"}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#738689]">No completed work yet.</p>
            )}
          </div>
        </section>
      )}

      {!masters.length ? (
        <EmptyState
          title="No active masters yet"
          description="Add your first master tailor to start assigning cutting and stitching work."
          icon={<UserCheck className="h-5 w-5" />}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {masters.map((m) => {
            const activeCount = m.currentAssignments?.length ?? 0;
            const loadPct = Math.min(100, activeCount * 20);
            return (
              <article
                key={m.id}
                onClick={() => openMaster(m)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") openMaster(m);
                }}
                role="button"
                tabIndex={0}
                className="crm-card cursor-pointer rounded-2xl p-5 transition hover:-translate-y-0.5 hover:border-[#0F766E]/40 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F5F3] text-xs font-bold text-[#0F766E]">
                      {getInitials(m.name)}
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8D6531]">
                        {m.shop.name}
                      </p>
                      <h4 className="text-base font-bold text-[#132A2E]">{m.name}</h4>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                    Active
                  </span>
                </div>

                <p className="mt-3 flex items-center gap-1.5 text-xs text-[#5D7276] tabular-nums">
                  <Phone className="h-3.5 w-3.5 text-[#849598]" />
                  {m.phone || "No phone added"}
                </p>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#64787B]">Active workload</span>
                    <span className="font-semibold text-[#132A2E] tabular-nums">
                      {activeCount} assignment{activeCount === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#EFEBE4]">
                    <div
                      className="h-full rounded-full bg-[#0F766E] transition-all"
                      style={{ width: `${loadPct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#F0ECE4] pt-3">
                  <span className="text-xs font-semibold text-[#0F766E]">View assignments →</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggle(m);
                    }}
                    className="text-xs font-medium text-[#738689] hover:text-rose-700"
                  >
                    Deactivate
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
