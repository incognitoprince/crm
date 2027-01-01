import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, Edit3, Image as ImageIcon, Plus, Search, Shirt, Users } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { GarmentSelect } from "../components/GarmentSelect";
import { LoadingState } from "../components/LoadingState";
import {
  createDesign,
  createGarment,
  getCustomers,
  getDesigns,
  getGarments,
  resolveMediaUrl,
  updateDesign,
  uploadDesignImage,
} from "../services/api";
import type { Customer, Design, Garment } from "../types";
import { cleanField, getInitials } from "../utils/format";

export function DesignsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [garments, setGarments] = useState<Garment[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerQuery, setCustomerQuery] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editingDesign, setEditingDesign] = useState<Design | null>(null);
  const [designNo, setDesignNo] = useState("");
  const [name, setName] = useState("");
  const [garment, setGarment] = useState("");
  const [showGarmentForm, setShowGarmentForm] = useState(false);
  const [newGarmentName, setNewGarmentName] = useState("");
  const [addingGarment, setAddingGarment] = useState(false);
  const [description, setDescription] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    setError("");
    try {
      const [c, d, g] = await Promise.all([getCustomers(), getDesigns(), getGarments()]);
      setCustomers(c.data);
      setDesigns(d.data);
      setGarments(g.data);
      if (selectedCustomer) {
        setSelectedCustomer(c.data.find((item) => item.id === selectedCustomer.id) ?? null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load Design Library");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const customerId = searchParams.get("customerId");
    if (customerId && customers.length) {
      setSelectedCustomer(customers.find((customer) => customer.id === customerId) ?? null);
    }
  }, [searchParams, customers]);

  function resetForm() {
    setDesignNo("");
    setName("");
    setGarment("");
    setShowGarmentForm(false);
    setNewGarmentName("");
    setDescription("");
    setImage(null);
    setError("");
    setEditingDesign(null);
  }
  function openAdd() {
    resetForm();
    setShowAdd(true);
  }
  function openEdit(design: Design) {
    setDesignNo(design.designNo);
    setName(design.name);
    setGarment(design.garmentMaster?.name ?? design.garment);
    setShowGarmentForm(false);
    setNewGarmentName("");
    setDescription(design.description ?? "");
    setImage(null);
    setError("");
    setEditingDesign(design);
    setShowAdd(true);
  }
  function closeForm() {
    setShowAdd(false);
    setEditingDesign(null);
    setShowGarmentForm(false);
    setNewGarmentName("");
  }

  async function handleAddGarment() {
    const trimmed = newGarmentName.trim();
    if (!trimmed) return;
    setAddingGarment(true);
    setError("");
    try {
      const result = await createGarment({ name: trimmed });
      setGarments((current) => {
        const without = current.filter((item) => item.id !== result.data.id);
        return [...without, result.data].sort(
          (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
        );
      });
      setGarment(result.data.name);
      setNewGarmentName("");
      setShowGarmentForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add garment");
    } finally {
      setAddingGarment(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!selectedCustomer) return;
    if (!garment) {
      setError("Choose a garment.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        designNo,
        name,
        garment,
        customerId: selectedCustomer.id,
        description: description || undefined,
      };
      const saved = editingDesign
        ? await updateDesign(editingDesign.id, payload)
        : await createDesign(payload);
      if (image) await uploadDesignImage(saved.data.id, image);
      setShowAdd(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save design");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading Design Library…" />;

  const customerDesigns = selectedCustomer
    ? designs.filter((item) => item.customerId === selectedCustomer.id)
    : [];
  const filteredCustomers = customers.filter((c) => {
    const q = customerQuery.trim().toLowerCase();
    return (
      !q ||
      [c.name, c.phone, c.customerNo].some((v) => (v ?? "").toLowerCase().includes(q))
    );
  });

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 crm-fade">
      <div>
        <p className="crm-eyebrow">Library</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">
          Design Library
        </h2>
        <p className="mt-1 text-sm text-[#5D7276]">
          Select a customer to view and manage their saved tailoring designs and photos.
        </p>
      </div>

      {error && <ErrorState message={error} />}

      {!selectedCustomer ? (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-sm font-semibold text-[#132A2E]">
              Choose customer ({filteredCustomers.length})
            </h3>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#849598]" />
              <input
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
                placeholder="Search customer…"
                className="h-10 w-full bg-white pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          {!filteredCustomers.length ? (
            <EmptyState
              title="No customers found"
              description="Try a different search or add a customer first to store their designs."
              icon={<Users className="h-5 w-5" />}
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredCustomers.map((customer) => {
                const count = designs.filter((d) => d.customerId === customer.id).length;
                const phone = cleanField(customer.phone);
                return (
                  <button
                    key={customer.id}
                    type="button"
                    onClick={() => setSelectedCustomer(customer)}
                    className="crm-card group rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-[#0F766E]/40 hover:shadow-md"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F5F3] text-xs font-bold text-[#0F766E]">
                        {getInitials(customer.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#132A2E]">{customer.name}</p>
                        <p className="truncate text-xs text-[#738689] tabular-nums">
                          {[customer.customerNo, phone].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-[#F0ECE4] pt-3 text-xs">
                      <span className="font-medium text-[#64787B] tabular-nums">
                        {count} design{count === 1 ? "" : "s"}
                      </span>
                      <span className="font-semibold text-[#0F766E] group-hover:underline">
                        View designs →
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <>
          <div className="crm-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
            <div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomer(null);
                  closeForm();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                All customers
              </button>
              <h3 className="mt-1 text-xl font-bold text-[#132A2E]">{selectedCustomer.name}</h3>
              <p className="text-xs text-[#64787B] tabular-nums">
                {customerDesigns.length} saved design{customerDesigns.length === 1 ? "" : "s"}
              </p>
            </div>
            <button type="button" onClick={openAdd} className="crm-btn-primary h-10 px-4 text-xs sm:text-sm">
              <Plus className="h-4 w-4" />
              Add design
            </button>
          </div>

          {showAdd && (
            <form onSubmit={submit} className="crm-card grid gap-3.5 rounded-2xl p-5 sm:grid-cols-2">
              <h4 className="font-semibold text-[#132A2E] sm:col-span-2">
                {editingDesign ? "Edit" : "Add"} design for {selectedCustomer.name}
              </h4>
              <label className="text-xs font-semibold text-[#465B5E]">
                Design number
                <input
                  required
                  value={designNo}
                  onChange={(e) => setDesignNo(e.target.value)}
                  className="mt-1 h-10 w-full px-3 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-[#465B5E]">
                Design name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 h-10 w-full px-3 text-sm"
                />
              </label>
              <div className="text-xs font-semibold text-[#465B5E]">
                <div className="flex items-center justify-between gap-3">
                  <span>Garment</span>
                  {user?.role === "ADMIN" && (
                    <button
                      type="button"
                      onClick={() => setShowGarmentForm((v) => !v)}
                      className="text-xs font-semibold text-[#0F766E] hover:underline"
                    >
                      {showGarmentForm ? "Cancel" : "+ Add garment"}
                    </button>
                  )}
                </div>
                <GarmentSelect
                  className="mt-1"
                  required
                  garments={garments.filter((item) => item.active)}
                  value={garment}
                  onChange={setGarment}
                  onDeleted={(deleted) =>
                    setGarments((current) => current.filter((item) => item.id !== deleted.id))
                  }
                  onError={setError}
                />
                {showGarmentForm && (
                  <div className="mt-2 flex gap-2 rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] p-2.5">
                    <input
                      autoFocus
                      value={newGarmentName}
                      onChange={(e) => setNewGarmentName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleAddGarment();
                        }
                      }}
                      placeholder="New garment name"
                      className="h-9 min-w-0 flex-1 bg-white px-3 text-sm"
                    />
                    <button
                      type="button"
                      disabled={addingGarment || !newGarmentName.trim()}
                      onClick={() => void handleAddGarment()}
                      className="crm-btn-primary h-9 px-3.5 text-xs"
                    >
                      {addingGarment ? "Adding…" : "Add"}
                    </button>
                  </div>
                )}
              </div>
              <label className="text-xs font-semibold text-[#465B5E]">
                Design image
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setImage(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full rounded-xl border border-dashed border-[#D6CEC1] bg-[#FAF9F6] px-3 py-2 text-xs"
                />
              </label>
              <label className="text-xs font-semibold text-[#465B5E] sm:col-span-2">
                Description
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="mt-1 w-full px-3 py-2 text-sm"
                />
              </label>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button type="button" onClick={closeForm} className="crm-btn-secondary px-4 py-2 text-xs">
                  Cancel
                </button>
                <button disabled={saving} className="crm-btn-primary px-4 py-2 text-xs">
                  {saving ? "Saving…" : editingDesign ? "Save changes" : "Save design"}
                </button>
              </div>
            </form>
          )}

          {!customerDesigns.length ? (
            <EmptyState
              title="No designs saved yet"
              description="Add a customer design reference image or sketch to reuse across orders."
              icon={<ImageIcon className="h-5 w-5" />}
              action={
                <button type="button" onClick={openAdd} className="crm-btn-primary px-4 py-2 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add first design
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {customerDesigns.map((design) => (
                <article
                  key={design.id}
                  className="crm-card group overflow-hidden rounded-2xl transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-[#E8F5F3]">
                    {design.imagePath ? (
                      <img
                        src={resolveMediaUrl(design.imagePath)}
                        alt={design.name || design.designNo}
                        className="h-full w-full object-contain bg-[#FAF9F6] transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-1 text-[#0F766E]/70">
                        <Shirt className="h-8 w-8" />
                        <span className="text-xs font-medium">No image uploaded</span>
                      </div>
                    )}
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h5 className="truncate font-bold text-[#132A2E] tabular-nums">
                          {design.designNo}
                        </h5>
                        <p className="mt-0.5 text-xs font-medium text-[#8D6531]">
                          {design.garmentMaster?.name ?? design.garment}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEdit(design)}
                        className="crm-btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                    </div>
                    {design.name && (
                      <p className="mt-2 truncate text-sm font-medium text-[#132A2E]">
                        {design.name}
                      </p>
                    )}
                    <p className="mt-1 line-clamp-2 text-xs text-[#64787B]">
                      {design.description || "No description"}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
