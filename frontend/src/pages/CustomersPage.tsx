import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { MessageCircle, Phone, Plus, Search, Trash2, Users } from "lucide-react";
import { ConfirmModal } from "../components/ConfirmModal";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { createCustomer, deactivateCustomer, getCustomers, getShops } from "../services/api";
import type { Customer, Shop } from "../types";
import { cleanField, getInitials } from "../utils/format";

export function CustomersPage() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [q, setQ] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [shopId, setShopId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingCustomerId, setDeletingCustomerId] = useState<string | null>(null);
  const [disableTarget, setDisableTarget] = useState<Customer | null>(null);

  const load = (query = q) =>
    getCustomers(query)
      .then((r) => {
        setCustomers(r.data);
        setError("");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Unable to load customers"))
      .finally(() => setLoading(false));

  useEffect(() => {
    void load("");
    getShops()
      .then((r) => setShops(r.data))
      .catch((e) => setError(e instanceof Error ? e.message : "Unable to load shops"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(q), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  async function confirmDeactivate() {
    if (!disableTarget) return;
    const customer = disableTarget;

    setError("");
    setDeletingCustomerId(customer.id);
    try {
      await deactivateCustomer(customer.id);
      setDisableTarget(null);
      await load(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to disable customer");
      setDisableTarget(null);
    } finally {
      setDeletingCustomerId(null);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await createCustomer({ name, phone, shopId: shopId || null });
      setName("");
      setPhone("");
      setShopId("");
      setShowForm(false);
      await load(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create customer");
    }
  }

  return (
    <>
      <div className="mx-auto max-w-[1440px] space-y-5 crm-fade">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="crm-eyebrow">Directory</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">
            Customers
          </h2>
          <p className="mt-1 text-sm text-[#5D7276]">
            Search customers to view measurements, designs, and complete order history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className={showForm ? "crm-btn-secondary h-10 px-4 text-xs sm:text-sm" : "crm-btn-primary h-10 px-4 text-xs sm:text-sm"}
        >
          {showForm ? (
            "Close form"
          ) : (
            <>
              <Plus className="h-4 w-4" /> Add customer
            </>
          )}
        </button>
      </div>

      {error && <ErrorState message={error} onRetry={() => void load(q)} />}

      {showForm && (
        <form onSubmit={submit} className="crm-card grid gap-3 rounded-2xl p-5 sm:grid-cols-4">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Customer full name"
            className="h-10 px-3.5 text-sm"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone (optional)"
            className="h-10 px-3.5 text-sm"
          />
          <select
            value={shopId}
            onChange={(e) => setShopId(e.target.value)}
            className="h-10 px-3 text-sm"
          >
            <option value="">Select branch…</option>
            {shops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button className="crm-btn-primary h-10 px-4 text-sm">Save customer</button>
        </form>
      )}

      <div className="crm-card overflow-hidden rounded-2xl">
        <div className="border-b border-[#EEE9E0] bg-[#FAF9F6] p-3.5">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#849598]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name, phone, or customer number…"
              className="h-10 w-full bg-white pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-4">
            <LoadingState label="Loading customers…" />
          </div>
        ) : !customers.length ? (
          <div className="p-6">
            <EmptyState
              title="No customers found"
              description={
                q.trim()
                  ? "No customer matched your search. Try a different name or phone number."
                  : "Add your first customer to store measurements and create orders."
              }
              icon={<Users className="h-5 w-5" />}
              action={
                !showForm && (
                  <button
                    type="button"
                    onClick={() => setShowForm(true)}
                    className="crm-btn-primary px-4 py-2 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add customer
                  </button>
                )
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="border-b border-[#EEE9E0] text-left text-[11px] uppercase tracking-[0.08em] text-[#64787B]">
                    <th className="px-5 py-3.5 font-semibold">Customer</th>
                    <th className="px-4 py-3.5 font-semibold">Contact</th>
                    <th className="px-4 py-3.5 font-semibold">Branch</th>
                    <th className="px-4 py-3.5 text-center font-semibold">Orders</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {customers.map((c) => {
                    const displayPhone = cleanField(c.phone);
                    const waDigits = displayPhone.replace(/[^\d]/g, "");
                    return (
                      <tr
                        key={c.id}
                        onClick={() => navigate("/customers/" + c.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") navigate("/customers/" + c.id);
                        }}
                        role="button"
                        tabIndex={0}
                        className="cursor-pointer transition hover:bg-[#E8F5F3]/35"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F5F3] text-xs font-bold text-[#0F766E]">
                              {getInitials(c.name)}
                            </div>
                            <div>
                              <p className="font-semibold text-[#132A2E]">{c.name}</p>
                              <p className="text-xs text-[#849598] tabular-nums">{c.customerNo}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[#546B6E] tabular-nums">
                          {displayPhone || "—"}
                        </td>
                        <td className="px-4 py-3.5 text-[#546B6E]">{c.shop?.name ?? "—"}</td>
                        <td className="px-4 py-3.5 text-center">
                          <span className="inline-flex min-w-[28px] justify-center rounded-full bg-[#F7F5F0] px-2.5 py-0.5 text-xs font-bold text-[#132A2E] tabular-nums">
                            {c._count?.orders ?? 0}
                          </span>
                        </td>
                        <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            {waDigits && (
                              <>
                                <a
                                  href={`tel:${displayPhone}`}
                                  aria-label={`Call ${c.name}`}
                                  title="Call"
                                  className="rounded-lg border border-[#E6E0D6] p-1.5 text-[#546B6E] transition hover:border-[#0F766E] hover:text-[#0F766E]"
                                >
                                  <Phone className="h-3.5 w-3.5" />
                                </a>
                                <a
                                  href={`https://wa.me/${waDigits}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label={`WhatsApp ${c.name}`}
                                  title="WhatsApp"
                                  className="rounded-lg border border-[#E6E0D6] p-1.5 text-emerald-700 transition hover:border-emerald-400 hover:bg-emerald-50"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                </a>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setDisableTarget(c)}
                              disabled={deletingCustomerId === c.id}
                              aria-label={`Disable ${c.name}`}
                              title="Disable customer"
                              className="rounded-lg border border-[#E6E0D6] p-1.5 text-[#9B4B43] transition hover:border-[#B94A48] hover:bg-[#FFF4F2] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-[#EEE9E0] px-5 py-3 text-xs text-[#738689]">
              {customers.length} customer{customers.length === 1 ? "" : "s"} shown
            </div>
          </>
        )}
      </div>
      </div>

      <ConfirmModal
        open={Boolean(disableTarget)}
        title={`Disable customer "${disableTarget?.name ?? ""}"?`}
        description="Their details, orders, measurements, designs, and invoices will be retained. The customer will be hidden from the active customer list."
        confirmLabel="Disable customer"
        cancelLabel="Cancel"
        tone="danger"
        busy={Boolean(disableTarget && deletingCustomerId === disableTarget.id)}
        onCancel={() => {
          if (!deletingCustomerId) setDisableTarget(null);
        }}
        onConfirm={() => void confirmDeactivate()}
      />
    </>
  );
}
