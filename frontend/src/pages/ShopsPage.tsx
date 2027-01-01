import { useEffect, useState, type FormEvent } from "react";
import { MapPin, Phone, Plus, Store } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { createShop, getShops, resolveMediaUrl, updateShop, uploadShopLogo } from "../services/api";
import type { Shop } from "../types";

const empty = {
  name: "",
  area: "",
  phone: "",
  whatsapp: "",
  email: "",
  arabicName: "",
  englishName: "",
  address: "",
  logoUrl: "",
};

export function ShopsPage() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [form, setForm] = useState(empty);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    try {
      setShops((await getShops()).data);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load shops");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function set(key: keyof typeof empty, value: string) {
    setForm((v) => ({ ...v, [key]: value }));
  }

  function open(shop: Shop) {
    setSelected(shop);
    setLogoFile(null);
    setForm({
      name: shop.name,
      area: shop.area,
      phone: shop.phone ?? shop.whatsapp ?? "",
      whatsapp: shop.whatsapp ?? shop.phone ?? "",
      email: shop.email ?? "",
      arabicName: shop.arabicName ?? "",
      englishName: shop.englishName ?? "",
      address: shop.address ?? "",
      logoUrl: shop.logoUrl ?? "",
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (selected) {
        await updateShop(selected.id, {
          ...form,
          phone: form.phone || null,
          whatsapp: form.phone || null,
          email: form.email || null,
          arabicName: form.arabicName || null,
          englishName: form.englishName || null,
          address: form.address || null,
          logoUrl: form.logoUrl || null,
        });
        if (logoFile) await uploadShopLogo(selected.id, logoFile);
      } else {
        const created = await createShop({
          ...form,
          phone: form.phone || undefined,
          whatsapp: form.phone || undefined,
        });
        if (logoFile) await uploadShopLogo(created.data.id, logoFile);
      }
      setForm(empty);
      setSelected(null);
      setShowForm(false);
      setLogoFile(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save shop");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 crm-fade">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="crm-eyebrow">Administration</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">
            Shops &amp; Branches
          </h2>
          <p className="mt-1 text-sm text-[#5D7276]">
            Maintain branch details, Arabic headers, and logos used across orders and invoices.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSelected(null);
            setForm(empty);
            setLogoFile(null);
            setShowForm((v) => !v);
          }}
          className={showForm ? "crm-btn-secondary h-10 px-4 text-xs sm:text-sm" : "crm-btn-primary h-10 px-4 text-xs sm:text-sm"}
        >
          {showForm ? (
            "Close form"
          ) : (
            <>
              <Plus className="h-4 w-4" /> Add shop
            </>
          )}
        </button>
      </section>

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {(showForm || selected) && (
        <form onSubmit={submit} className="crm-card rounded-2xl p-5 sm:p-6">
          <div className="border-b border-[#EEE9E0] pb-4">
            <h4 className="font-semibold text-[#132A2E]">{selected ? "Edit branch" : "Add branch"}</h4>
            <p className="mt-1 text-xs text-[#64787B]">
              Only available information needs to be filled. Missing fields are skipped on invoices.
            </p>
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {(
              [
                ["name", "Shop name", true],
                ["area", "Area / branch", true],
                ["arabicName", "Arabic business name", false],
                ["englishName", "English business name", false],
                ["phone", "Tel / WhatsApp", false],
                ["email", "Email", false],
                ["logoUrl", "Logo URL", false],
              ] as const
            ).map(([key, label, required]) => (
              <label key={key} className="text-xs font-semibold text-[#465B5E]">
                {label}
                <input
                  required={required}
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                  className="mt-1.5 h-10 w-full px-3 text-sm"
                />
              </label>
            ))}
            <label className="text-xs font-semibold text-[#465B5E] md:col-span-2">
              Invoice header logo (optional)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full rounded-xl border border-dashed border-[#D6CEC1] bg-[#FAF9F6] px-3 py-2.5 text-xs"
              />
              <span className="mt-1 block text-xs font-normal text-[#738689]">
                Upload the logo/header image displayed on printed invoices.
              </span>
            </label>
            <label className="text-xs font-semibold text-[#465B5E] md:col-span-2">
              Address
              <textarea
                value={form.address}
                onChange={(e) => set("address", e.target.value)}
                rows={3}
                className="mt-1.5 w-full p-3 text-sm"
              />
            </label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setShowForm(false);
                setForm(empty);
                setLogoFile(null);
              }}
              className="crm-btn-secondary px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button disabled={saving} className="crm-btn-primary px-5 py-2 text-xs">
              {saving ? "Saving…" : "Save shop"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <LoadingState label="Loading branches…" />
      ) : !shops.length ? (
        <EmptyState
          title="No active shops yet"
          description="Add your first tailoring branch to assign orders and generate branded invoices."
          icon={<Store className="h-5 w-5" />}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {shops.map((shop) => {
            const logoSrc = shop.logoPath || shop.logoUrl;
            return (
              <article
                key={shop.id}
                onClick={() => open(shop)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") open(shop);
                }}
                className="crm-card cursor-pointer rounded-2xl p-5 transition hover:-translate-y-0.5 hover:border-[#0F766E]/40 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  {logoSrc ? (
                    <img
                      src={resolveMediaUrl(logoSrc)}
                      alt={shop.name}
                      className="h-11 max-w-[112px] rounded-lg object-contain"
                    />
                  ) : (
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F5F3] text-[#0F766E]">
                      <Store className="h-5 w-5" />
                    </div>
                  )}
                  <span className="rounded-full bg-[#F8F2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#8D6531]">
                    Branch
                  </span>
                </div>
                <h4 className="mt-4 text-lg font-bold text-[#132A2E]">{shop.name}</h4>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-[#5D7276]">
                  <MapPin className="h-3.5 w-3.5 text-[#849598]" />
                  {shop.area}
                </p>
                {shop.arabicName && (
                  <p dir="rtl" className="mt-2.5 text-right text-sm font-semibold text-[#132A2E]">
                    {shop.arabicName}
                  </p>
                )}
                {shop.englishName && (
                  <p className="mt-1 text-xs text-[#546B6E]">{shop.englishName}</p>
                )}
                {shop.phone && (
                  <p className="mt-3 flex items-center gap-1.5 border-t border-[#F0ECE4] pt-3 text-xs font-medium text-[#546B6E] tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-[#0F766E]" />
                    {shop.phone}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}