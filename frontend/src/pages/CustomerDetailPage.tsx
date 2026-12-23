import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Edit3, MessageCircle, Phone, Plus, Ruler } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { OrderStatusBadge } from "../components/StatusBadge";
import {
  createGarment,
  getCustomer,
  getGarments,
  getShops,
  saveMeasurement,
  updateCustomer,
} from "../services/api";
import type { CustomerDetail, Garment, GarmentType, Shop } from "../types";
import { cleanField, formatKwd, getInitials, humanize } from "../utils/format";

const fields: Record<GarmentType, string[]> = {
  THOBE: ["length", "shoulder", "chest", "waist", "sleeve", "neck"],
  SHIRT: ["length", "shoulder", "chest", "waist", "sleeve", "neck"],
  TROUSER: ["length", "waist", "hip", "thigh", "bottom"],
  SUIT: ["jacketLength", "shoulder", "chest", "sleeve", "trouserLength", "waist"],
  OTHER: ["length", "shoulder", "chest", "waist", "sleeve"],
};

export function CustomerDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [shops, setShops] = useState<Shop[]>([]);
  const [garments, setGarments] = useState<Garment[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [measurementOpen, setMeasurementOpen] = useState(false);
  const [garment, setGarment] = useState<GarmentType>("");
  const [showGarmentForm, setShowGarmentForm] = useState(false);
  const [newGarmentName, setNewGarmentName] = useState("");
  const [profileName, setProfileName] = useState("Standard");
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");

  async function load() {
    if (!id) return;
    try {
      setCustomer((await getCustomer(id)).data);
      setShops((await getShops()).data);
      setGarments((await getGarments()).data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load customer");
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const measurementFields = useMemo(() => (garment ? (fields[garment] ?? fields.OTHER) : []), [garment]);

  function startMeasurement() {
    setGarment("");
    setValues({});
    setProfileName("Standard");
    setNotes("");
    setMeasurementOpen(true);
  }

  function selectMeasurementGarment(value: string) {
    const g = value as GarmentType;
    const existing = customer?.measurements.find((m) => m.garment === g);
    const nextFields = fields[g] ?? fields.OTHER;
    setGarment(g);
    setValues(Object.fromEntries(nextFields.map((f) => [f, existing?.values[f]?.toString() ?? ""])));
    setProfileName(existing?.profileName ?? "Standard");
    setNotes(existing?.notes ?? "");
  }

  async function addGarment() {
    const name = newGarmentName.trim();
    if (!name) return;
    setError("");
    try {
      const result = await createGarment({ name });
      setGarments((current) =>
        [...current, result.data].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
      );
      setNewGarmentName("");
      setShowGarmentForm(false);
      setGarment("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to add garment");
    }
  }

  async function submitMeasurement() {
    try {
      if (!garment) {
        setError("Choose a garment before saving the measurement.");
        return;
      }
      const parsed = Object.fromEntries(
        Object.entries(values)
          .filter(([, v]) => v !== "")
          .map(([k, v]) => [k, Number(v)]),
      );
      await saveMeasurement({ customerId: id!, garment, profileName, values: parsed, notes: notes || null });
      setMeasurementOpen(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save measurement");
    }
  }

  async function saveCustomer(form: HTMLFormElement) {
    const data = new FormData(form);
    try {
      await updateCustomer(id!, {
        name: String(data.get("name")),
        phone: String(data.get("phone")),
        email: String(data.get("email") || ""),
        address: String(data.get("address") || ""),
        notes: String(data.get("notes") || ""),
        shopId: String(data.get("shopId") || "") || null,
      });
      setEditing(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update customer");
    }
  }

  if (error && !customer) return <ErrorState message={error} />;
  if (!customer) return <LoadingState label="Loading customer…" />;

  const displayPhone = cleanField(customer.phone);
  const waDigits = displayPhone.replace(/[^\d]/g, "");
  const displayEmail = cleanField(customer.email);
  const displayAddress = cleanField(customer.address);

  return (
    <div className="mx-auto max-w-6xl space-y-5 crm-fade">
      <Link
        to="/customers"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5D7276] hover:text-[#0F766E]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to customers
      </Link>

      {error && <ErrorState message={error} />}

      <section className="crm-card rounded-2xl p-5 sm:p-6">
        {!editing ? (
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#10343B] to-[#0F766E] text-lg font-bold text-white shadow-sm">
                {getInitials(customer.name)}
              </div>
              <div>
                <p className="text-xs font-semibold text-[#8D6531] tabular-nums">{customer.customerNo}</p>
                <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-[#132A2E]">
                  {customer.name}
                </h2>
                <p className="mt-1 text-sm text-[#546B6E]">
                  {[displayPhone, customer.shop?.name ?? "No branch"].filter(Boolean).join(" · ")}
                </p>
                {(displayEmail || displayAddress) && (
                  <p className="mt-0.5 text-xs text-[#738689]">
                    {[displayEmail, displayAddress].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {waDigits && (
                <>
                  <a href={`tel:${displayPhone}`} className="crm-btn-secondary h-9 px-3 text-xs">
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                  <a
                    href={`https://wa.me/${waDigits}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </a>
                </>
              )}
              <button type="button" onClick={() => setEditing(true)} className="crm-btn-secondary h-9 px-3.5 text-xs">
                <Edit3 className="h-3.5 w-3.5" /> Edit
              </button>
              <Link
                to={`/orders/new?customerId=${encodeURIComponent(customer.id)}`}
                className="crm-btn-primary h-9 px-4 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> New order
              </Link>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveCustomer(e.currentTarget);
            }}
            className="grid gap-3 sm:grid-cols-2"
          >
            <input name="name" required defaultValue={customer.name} placeholder="Name" className="h-10 px-3 text-sm" />
            <input name="phone" required defaultValue={customer.phone} placeholder="Phone" className="h-10 px-3 text-sm" />
            <input name="email" defaultValue={customer.email ?? ""} placeholder="Email" className="h-10 px-3 text-sm" />
            <select name="shopId" defaultValue={customer.shop?.id ?? ""} className="h-10 px-3 text-sm">
              <option value="">No branch</option>
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              name="address"
              defaultValue={customer.address ?? ""}
              placeholder="Address"
              className="h-10 px-3 text-sm sm:col-span-2"
            />
            <textarea
              name="notes"
              defaultValue={customer.notes ?? ""}
              placeholder="Customer notes"
              rows={3}
              className="px-3 py-2 text-sm sm:col-span-2"
            />
            <div className="flex gap-2 sm:col-span-2">
              <button className="crm-btn-primary px-4 py-2 text-xs">Save changes</button>
              <button type="button" onClick={() => setEditing(false)} className="crm-btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Measurements */}
        <section className="crm-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="font-semibold text-[#132A2E]">Measurements</h4>
              <p className="text-xs text-[#64787B]">Stored garment profiles in centimeters (cm).</p>
            </div>
            <button type="button" onClick={startMeasurement} className="crm-btn-primary h-9 px-3.5 text-xs">
              <Ruler className="h-3.5 w-3.5" /> Add
            </button>
          </div>

          {measurementOpen && (
            <div className="mt-4 rounded-2xl border border-[#E6E0D6] bg-[#FAF9F6] p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="text-xs font-semibold text-[#465B5E]">
                  <div className="flex items-center justify-between gap-2">
                    <span>Garment</span>
                    <button
                      type="button"
                      onClick={() => setShowGarmentForm((v) => !v)}
                      className="font-semibold text-[#0F766E] hover:underline"
                    >
                      + Add garment
                    </button>
                  </div>
                  <select
                    value={garment}
                    onChange={(e) => selectMeasurementGarment(e.target.value)}
                    className="mt-1 h-10 w-full bg-white px-3 text-sm"
                  >
                    <option value="">Choose garment…</option>
                    {garments.map((g) => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  {showGarmentForm && (
                    <div className="mt-2 flex gap-2 rounded-xl bg-white p-2">
                      <input
                        autoFocus
                        value={newGarmentName}
                        onChange={(e) => setNewGarmentName(e.target.value)}
                        placeholder="New garment name"
                        className="h-8 min-w-0 flex-1 px-2 text-xs"
                      />
                      <button type="button" onClick={addGarment} className="crm-btn-primary px-3 text-xs">
                        Add
                      </button>
                    </div>
                  )}
                </div>
                <label className="text-xs font-semibold text-[#465B5E]">
                  Profile name
                  <input
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Profile name"
                    className="mt-1 h-10 w-full bg-white px-3 text-sm"
                  />
                </label>
                {measurementFields.map((field) => (
                  <label key={field} className="text-xs font-semibold text-[#465B5E]">
                    {humanize(field)} (cm)
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={values[field] ?? ""}
                      onChange={(e) => setValues((v) => ({ ...v, [field]: e.target.value }))}
                      className="mt-1 h-10 w-full bg-white px-3 text-sm tabular-nums"
                    />
                  </label>
                ))}
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Measurement notes"
                  rows={2}
                  className="bg-white px-3 py-2 text-sm sm:col-span-2"
                />
              </div>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => void submitMeasurement()} className="crm-btn-primary px-4 py-2 text-xs">
                  Save measurement
                </button>
                <button type="button" onClick={() => setMeasurementOpen(false)} className="crm-btn-secondary px-4 py-2 text-xs">
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 space-y-3">
            {customer.measurements.map((m) => (
              <div key={m.id} className="rounded-xl border border-[#EEE9E0] bg-[#FAF9F6] p-4">
                <div className="flex items-center justify-between">
                  <strong className="text-sm font-semibold text-[#132A2E]">{humanize(m.garment)}</strong>
                  <span className="rounded-full bg-[#F8F2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#8D6531]">
                    {m.profileName}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {Object.entries(m.values).map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-lg border border-[#E6E0D6] bg-white px-3 py-2 text-center"
                    >
                      <p className="text-[11px] text-[#738689]">{humanize(k)}</p>
                      <p className="mt-0.5 text-sm font-bold text-[#132A2E] tabular-nums">{v} cm</p>
                    </div>
                  ))}
                </div>
                {m.notes && <p className="mt-2.5 text-xs text-[#64787B]">{m.notes}</p>}
              </div>
            ))}
            {!customer.measurements.length && (
              <EmptyState
                title="No measurements saved"
                description="Record garment measurements to speed up repeat tailoring orders."
                icon={<Ruler className="h-5 w-5" />}
              />
            )}
          </div>
        </section>

        {/* Order History */}
        <section className="crm-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-semibold text-[#132A2E]">Order history</h4>
              <p className="text-xs text-[#64787B]">{customer.orders.length} order(s)</p>
            </div>
            <Link
              to={`/orders/new?customerId=${encodeURIComponent(customer.id)}`}
              className="text-xs font-semibold text-[#0F766E] hover:underline"
            >
              + New order
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {customer.orders.map((o) => (
              <Link
                to={"/orders/" + o.id}
                key={o.id}
                className="block rounded-xl border border-[#EEE9E0] p-4 transition hover:border-[#0F766E]/40 hover:bg-[#FAF9F6]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F766E] tabular-nums">{o.orderNo}</p>
                    <p className="mt-0.5 truncate text-sm text-[#132A2E]">{o.description || humanize(o.garment)}</p>
                  </div>
                  <OrderStatusBadge status={o.status} />
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs text-[#64787B]">
                  <span className="tabular-nums">{o.quantity} item(s)</span>
                  {user?.role === "ADMIN" && (
                    <span className="font-bold text-[#132A2E] tabular-nums">
                      {formatKwd(o.totalAmountFils)}
                    </span>
                  )}
                </div>
              </Link>
            ))}
            {!customer.orders.length && (
              <p className="py-8 text-center text-sm text-[#738689]">No orders placed yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
