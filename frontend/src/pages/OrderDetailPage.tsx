import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Edit3,
  ExternalLink,
  FileText,
  Plus,
  Scissors,
  Shirt,
  Store,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorState } from "../components/ErrorState";
import { GarmentSelect } from "../components/GarmentSelect";
import { LoadingState } from "../components/LoadingState";
import { DueBadge, OrderStatusBadge } from "../components/StatusBadge";
import {
  createOrderDesign,
  deleteOrderDesign,
  getDesigns,
  getGarments,
  getOrder,
  getShops,
  resolveMediaUrl,
  updateOrder,
  updateOrderDesign,
  updateOrderStatus,
} from "../services/api";
import type { Design, Garment, Order, OrderStatus, Shop } from "../types";
import {
  cleanField,
  formatDate,
  formatKwd,
  getDueMeta,
  humanize,
  ORDER_STATUSES,
  PIPELINE_STAGES,
  STATUS_META,
} from "../utils/format";

export function OrderDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [editingDesignId, setEditingDesignId] = useState<string | "new" | null>(null);
  const [designSource, setDesignSource] = useState<"existing" | "upload">("existing");
  const [selectedDesignId, setSelectedDesignId] = useState("");
  const [designImage, setDesignImage] = useState<File | null>(null);
  const [designSaving, setDesignSaving] = useState(false);
  const [designError, setDesignError] = useState("");
  const [removeDesignId, setRemoveDesignId] = useState<string | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [error, setError] = useState("");
  const [editingOrder, setEditingOrder] = useState(false);
  const [orderDateDraft, setOrderDateDraft] = useState("");
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [deliveryDateDraft, setDeliveryDateDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [orderSaving, setOrderSaving] = useState(false);
  const [shops, setShops] = useState<Shop[]>([]);
  const [garments, setGarments] = useState<Garment[]>([]);
  const [shopIdDraft, setShopIdDraft] = useState("");
  const [garmentDraft, setGarmentDraft] = useState("");
  const [sizeRowsDraft, setSizeRowsDraft] = useState<Array<{ id: string; size: string; quantity: string }>>([]);

  async function loadOrder() {
    if (!id) return;
    const result = await getOrder(id);
    setOrder(result.data);
  }

  useEffect(() => {
    if (id) loadOrder().catch((e) => setError(e instanceof Error ? e.message : "Unable to load order"));
    Promise.all([getShops(), getGarments()])
      .then(([shopResult, garmentResult]) => {
        setShops(shopResult.data);
        setGarments(garmentResult.data);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Unable to load order edit options"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function beginOrderEdit() {
    if (!order) return;
    setOrderDateDraft(new Date(order.orderDate).toISOString().slice(0, 16));
    setDescriptionDraft(order.description || "");
    setDeliveryDateDraft(order.deliveryDate ? new Date(order.deliveryDate).toISOString().slice(0, 10) : "");
    setNotesDraft(order.notes || "");
    setShopIdDraft(order.shop?.id ?? "");
    setGarmentDraft(order.garmentMaster?.name ?? order.garment);
    setSizeRowsDraft(
      order.sizeBreakdowns.map((row) => ({ id: row.id, size: row.size, quantity: String(row.quantity) })),
    );
    setEditingOrder(true);
  }

  async function saveOrderEdit() {
    if (!order) return;
    setOrderSaving(true);
    setError("");
    try {
      const sizeBreakdowns = sizeRowsDraft
        .filter((row) => row.size && Number(row.quantity) > 0)
        .map((row) => ({ size: row.size, quantity: Number(row.quantity) }));
      const quantity = sizeBreakdowns.reduce((sum, row) => sum + row.quantity, 0);
      if (!quantity) throw new Error("Add at least one size with a quantity.");
      if (hasSizeAssignments) {
        const assigned: Record<string, number> = {};
        for (const assignment of [
          ...(order.masterAssignments ?? []),
          ...order.designs.flatMap((item) => item.assignments ?? []),
        ]) {
          assigned[assignment.size] = (assigned[assignment.size] ?? 0) + assignment.quantity;
        }
        for (const [size, assignedQty] of Object.entries(assigned)) {
          const requestedQty = sizeBreakdowns.find((row) => row.size === size)?.quantity ?? 0;
          if (requestedQty < assignedQty)
            throw new Error(
              `Size ${size} must remain at least ${assignedQty} because that quantity is already assigned to masters.`,
            );
        }
      }
      const result = await updateOrder(order.id, {
        shopId: shopIdDraft || null,
        garment: garmentDraft as Order["garment"],
        quantity,
        sizeBreakdowns,
        orderDate: new Date(orderDateDraft).toISOString(),
        description: descriptionDraft,
        deliveryDate: deliveryDateDraft ? new Date(deliveryDateDraft + "T00:00:00").toISOString() : null,
        notes: notesDraft,
      });
      setOrder(result.data);
      setEditingOrder(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to edit order");
    } finally {
      setOrderSaving(false);
    }
  }

  async function change(status: OrderStatus) {
    if (!order) return;
    try {
      setOrder((await updateOrderStatus(order.id, status)).data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update order");
    }
  }

  async function openDesignEditor(orderDesignId: string | null, currentDesignId?: string | null) {
    setDesignError("");
    setDesignImage(null);
    setEditingDesignId(orderDesignId ?? "new");
    setSelectedDesignId(currentDesignId ?? "");
    setDesignSource(currentDesignId ? "existing" : "upload");
    if (order) {
      try {
        const result = await getDesigns(order.garment);
        setDesigns(result.data);
      } catch (e) {
        setDesignError(e instanceof Error ? e.message : "Unable to load Design Library");
      }
    }
  }

  function closeDesignEditor() {
    setEditingDesignId(null);
    setDesignImage(null);
    setDesignError("");
  }

  async function saveDesign() {
    if (!order) return;
    setDesignError("");
    if (designSource === "existing" && !selectedDesignId) {
      setDesignError("Select a Design Library design.");
      return;
    }
    if (designSource === "upload" && !designImage) {
      setDesignError("Choose an image to upload.");
      return;
    }

    setDesignSaving(true);
    try {
      if (editingDesignId && editingDesignId !== "new") {
        await updateOrderDesign(order.id, editingDesignId, {
          designId: designSource === "existing" ? selectedDesignId : undefined,
          file: designSource === "upload" ? designImage ?? undefined : undefined,
        });
      } else {
        await createOrderDesign(order.id, {
          designId: designSource === "existing" ? selectedDesignId : undefined,
          file: designSource === "upload" ? designImage ?? undefined : undefined,
        });
      }
      await loadOrder();
      closeDesignEditor();
    } catch (e) {
      setDesignError(e instanceof Error ? e.message : "Unable to save design");
    } finally {
      setDesignSaving(false);
    }
  }

  async function confirmRemoveDesign() {
    if (!order || !removeDesignId) return;
    setDesignError("");
    try {
      await deleteOrderDesign(order.id, removeDesignId);
      setRemoveDesignId(null);
      await loadOrder();
    } catch (e) {
      setDesignError(e instanceof Error ? e.message : "Unable to remove design");
      setRemoveDesignId(null);
    }
  }

  if (error) return <ErrorState message={error} />;
  if (!order) return <LoadingState label="Loading order…" />;

  const balance = Math.max(0, order.totalAmountFils - order.paidAmountFils);
  const paidPct =
    order.totalAmountFils > 0
      ? Math.min(100, Math.round((order.paidAmountFils / order.totalAmountFils) * 100))
      : 0;
  const editingDesign =
    typeof editingDesignId === "string" && editingDesignId !== "new"
      ? order.designs.find((d) => d.id === editingDesignId)
      : undefined;
  const editingLocked = !!editingDesign?.assignments?.length;
  const hasSizeAssignments =
    (order.masterAssignments?.length ?? 0) > 0 || order.designs.some((item) => item.assignments?.length);
  const stageIndex = PIPELINE_STAGES.indexOf(order.status);
  const due = getDueMeta(order.deliveryDate, order.status);
  const customerPhone = cleanField(order.customer.phone);
  const linkedInvoices = order.linkedInvoices ?? [];

  function handleCreateInvoiceClick() {
    if (!order) return;
    if (linkedInvoices.length > 0) {
      setShowInvoiceModal(true);
      return;
    }
    navigate(`/bills?new=1&orderId=${order.id}`);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 crm-fade">
      <Link
        to="/orders"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5D7276] hover:text-[#0F766E]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to orders
      </Link>

      {/* Hero Card + Workflow Stepper */}
      <section className="crm-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E] tabular-nums">
                {order.orderNo}
              </span>
              <OrderStatusBadge status={order.status} />
              <DueBadge label={due.label} tone={due.tone} />
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#132A2E]">
              {order.customer.name}
            </h2>
            <p className="mt-1 text-sm text-[#5D7276]">
              {order.description || "No order description"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={beginOrderEdit} className="crm-btn-secondary h-9 px-3.5 text-xs">
              <Edit3 className="h-3.5 w-3.5" />
              Edit order
            </button>
            <button
              type="button"
              onClick={() => openDesignEditor(null)}
              className="crm-btn-secondary h-9 px-3.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Add design
            </button>
            <Link to={"/production?orderId=" + order.id} className="crm-btn-secondary h-9 px-3.5 text-xs">
              <Scissors className="h-3.5 w-3.5" />
              Masters
            </Link>
            <select
              value={order.status}
              onChange={(e) => change(e.target.value as OrderStatus)}
              className="h-9 bg-white px-3 text-xs font-semibold"
              aria-label="Order status"
            >
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
            </select>
            <Link to="/orders" className="crm-btn-primary h-9 px-4 text-xs">
              Done
            </Link>
          </div>
        </div>

        {/* Visual Pipeline Stepper */}
        {order.status !== "CANCELLED" && (
          <div className="mt-6 overflow-x-auto border-t border-[#EEE9E0] pt-5">
            <div className="flex min-w-[620px] items-center justify-between gap-1">
              {PIPELINE_STAGES.map((stage, idx) => {
                const completed = stageIndex > idx;
                const current = stageIndex === idx;
                return (
                  <div key={stage} className="flex flex-1 items-center last:flex-none">
                    <button
                      type="button"
                      onClick={() => void change(stage)}
                      className="group flex flex-col items-center gap-1.5"
                      title={`Move to ${STATUS_META[stage].label}`}
                    >
                      <span
                        className={
                          "flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold transition " +
                          (completed
                            ? "bg-[#0F766E] text-white"
                            : current
                              ? "bg-[#0F766E] text-white ring-4 ring-[#0F766E]/20"
                              : "border border-[#D6CEC1] bg-white text-[#849598] group-hover:border-[#0F766E] group-hover:text-[#0F766E]")
                        }
                      >
                        {completed ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                      </span>
                      <span
                        className={
                          "whitespace-nowrap text-[11px] font-semibold " +
                          (current || completed ? "text-[#132A2E]" : "text-[#849598]")
                        }
                      >
                        {STATUS_META[stage].label}
                      </span>
                    </button>
                    {idx < PIPELINE_STAGES.length - 1 && (
                      <div
                        className={
                          "mx-1.5 mb-5 h-0.5 flex-1 rounded-full " +
                          (stageIndex > idx ? "bg-[#0F766E]" : "bg-[#E6E0D6]")
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {editingOrder && (
        <section className="crm-card rounded-2xl p-5">
          <h4 className="font-semibold text-[#132A2E]">Edit order details</h4>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-[#465B5E]">
              Stitching shop
              <select
                value={shopIdDraft}
                onChange={(e) => setShopIdDraft(e.target.value)}
                className="mt-1 h-10 w-full px-3 text-sm"
              >
                <option value="">Unassigned</option>
                {shops.map((shop) => (
                  <option key={shop.id} value={shop.id}>
                    {shop.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="text-xs font-semibold text-[#465B5E]">
              <span className="block">Garment</span>
              <GarmentSelect
                className="mt-1"
                garments={garments}
                value={garmentDraft}
                onChange={setGarmentDraft}
                onDeleted={(deleted) =>
                  setGarments((current) => current.filter((item) => item.id !== deleted.id))
                }
                onError={setError}
                placeholder="Choose garment…"
              />
            </div>
            <label className="text-xs font-semibold text-[#465B5E]">
              Order date &amp; time
              <input
                type="datetime-local"
                value={orderDateDraft}
                onChange={(e) => setOrderDateDraft(e.target.value)}
                className="mt-1 h-10 w-full px-3 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-[#465B5E]">
              Delivery date
              <input
                type="date"
                value={deliveryDateDraft}
                onChange={(e) => setDeliveryDateDraft(e.target.value)}
                className="mt-1 h-10 w-full px-3 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-[#465B5E] sm:col-span-2">
              Description
              <input
                value={descriptionDraft}
                onChange={(e) => setDescriptionDraft(e.target.value)}
                className="mt-1 h-10 w-full px-3 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-[#465B5E] sm:col-span-2">
              Notes
              <textarea
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                rows={3}
                className="mt-1 w-full px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="mt-5 border-t border-[#EEE9E0] pt-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h5 className="text-sm font-semibold text-[#132A2E]">Size quantities</h5>
                <p className="text-xs text-[#64787B]">Total is recalculated from these rows.</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSizeRowsDraft((rows) => [...rows, { id: String(Date.now()), size: "", quantity: "" }])
                }
                className="crm-btn-secondary px-3 py-1.5 text-xs"
              >
                + Add size
              </button>
            </div>
            {hasSizeAssignments && (
              <p className="mt-2 text-xs text-amber-700">
                You can edit sizes. Quantities already assigned to masters must remain covered.
              </p>
            )}
            <div className="mt-3 space-y-2">
              {sizeRowsDraft.map((row) => (
                <div key={row.id} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                  <input
                    aria-label="Size"
                    value={row.size}
                    onChange={(e) =>
                      setSizeRowsDraft((rows) =>
                        rows.map((item) => (item.id === row.id ? { ...item, size: e.target.value } : item)),
                      )
                    }
                    placeholder="Size (e.g. 58, M, 12yr)"
                    className="h-10 px-3 text-sm"
                  />
                  <input
                    aria-label="Quantity"
                    type="number"
                    min="1"
                    value={row.quantity}
                    onChange={(e) =>
                      setSizeRowsDraft((rows) =>
                        rows.map((item) =>
                          item.id === row.id ? { ...item, quantity: e.target.value } : item,
                        ),
                      )
                    }
                    className="h-10 px-3 text-sm tabular-nums"
                  />
                  <button
                    type="button"
                    disabled={sizeRowsDraft.length === 1}
                    onClick={() => setSizeRowsDraft((rows) => rows.filter((item) => item.id !== row.id))}
                    className="crm-btn-danger px-3 text-xs"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <p className="mt-2 text-sm font-semibold text-[#0F766E] tabular-nums">
              Total quantity: {sizeRowsDraft.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0)}
            </p>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setEditingOrder(false)} className="crm-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button
              type="button"
              disabled={orderSaving || !orderDateDraft}
              onClick={() => void saveOrderEdit()}
              className="crm-btn-primary px-4 py-2 text-xs"
            >
              {orderSaving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </section>
      )}

      {/* Quick Metadata Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <section className="crm-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#64787B]">
            <User className="h-4 w-4 text-[#0F766E]" /> Customer
          </div>
          <Link
            to={"/customers/" + order.customer.id}
            className="mt-2 block font-semibold text-[#132A2E] hover:text-[#0F766E] hover:underline"
          >
            {order.customer.name}
          </Link>
          {customerPhone && <p className="text-xs text-[#64787B] tabular-nums">{customerPhone}</p>}
        </section>
        <section className="crm-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#64787B]">
            <Store className="h-4 w-4 text-[#0F766E]" /> Stitching branch
          </div>
          <p className="mt-2 font-semibold text-[#132A2E]">{order.shop?.name ?? "Unassigned"}</p>
          <p className="text-xs text-[#64787B]">{order.shop?.area ?? ""}</p>
        </section>
        <section className="crm-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#64787B]">
            <Shirt className="h-4 w-4 text-[#0F766E]" /> Garment
          </div>
          <p className="mt-2 font-semibold text-[#132A2E]">
            {humanize(order.garmentMaster?.name ?? order.garment)}
          </p>
          <p className="text-xs text-[#64787B] tabular-nums">{order.quantity} piece(s)</p>
        </section>
        <section className="crm-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#64787B]">
            <Calendar className="h-4 w-4 text-[#8D6531]" /> Delivery date
          </div>
          <p className="mt-2 font-semibold text-[#132A2E]">
            {order.deliveryDate ? formatDate(order.deliveryDate) : "Not scheduled"}
          </p>
          <p className="text-xs text-[#64787B]">Ordered {formatDate(order.orderDate)}</p>
        </section>
      </div>

      {/* Design Gallery */}
      <section className="crm-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-semibold text-[#132A2E]">Designs &amp; reference images</h4>
            <p className="mt-0.5 text-xs text-[#64787B]">
              Attach a Design Library design or upload a customer-supplied photo.
            </p>
          </div>
          {!editingDesignId && (
            <button
              type="button"
              onClick={() => openDesignEditor(null)}
              className="text-xs font-semibold text-[#0F766E] hover:underline"
            >
              + Add design
            </button>
          )}
        </div>

        {designError && (
          <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{designError}</p>
        )}

        {editingDesignId !== null && (
          <div className="mt-4 rounded-2xl border border-[#E6E0D6] bg-[#FAF9F6] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h5 className="font-semibold text-[#132A2E]">
                  {editingDesign ? "Edit order design" : "Add order design"}
                </h5>
                <p className="mt-0.5 text-xs text-[#64787B]">
                  Choose an existing design or upload a customer image.
                </p>
              </div>
              <button type="button" onClick={closeDesignEditor} className="text-xs font-semibold text-[#64787B] hover:underline">
                Cancel
              </button>
            </div>

            {editingLocked ? (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                This design is locked because master work has already been assigned to it. Remove the master
                assignments before changing or removing the design.
              </p>
            ) : (
              <>
                <div className="mt-3 inline-flex rounded-xl border border-[#E6E0D6] bg-white p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setDesignSource("existing")}
                    className={
                      "rounded-lg px-3 py-1.5 font-semibold transition " +
                      (designSource === "existing" ? "bg-[#0F766E] text-white" : "text-[#546B6E]")
                    }
                  >
                    Existing design
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesignSource("upload")}
                    className={
                      "rounded-lg px-3 py-1.5 font-semibold transition " +
                      (designSource === "upload" ? "bg-[#0F766E] text-white" : "text-[#546B6E]")
                    }
                  >
                    Upload image
                  </button>
                </div>

                {designSource === "existing" ? (
                  <div className="mt-3">
                    <select
                      value={selectedDesignId}
                      onChange={(e) => setSelectedDesignId(e.target.value)}
                      className="h-10 w-full bg-white px-3 text-sm"
                    >
                      <option value="">Choose from Design Library…</option>
                      {designs.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.designNo} · {d.name}
                        </option>
                      ))}
                    </select>
                    {!designs.length && (
                      <p className="mt-2 text-xs text-amber-700">
                        No reusable designs for this garment yet. You can upload the customer&apos;s image instead.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-3">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setDesignImage(e.target.files?.[0] ?? null)}
                      className="w-full rounded-xl border border-dashed border-[#D6CEC1] bg-white p-3 text-sm"
                    />
                    {designImage && <p className="mt-2 text-xs text-[#546B6E]">{designImage.name}</p>}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  {editingDesign && (
                    <button
                      type="button"
                      onClick={() => setRemoveDesignId(editingDesign.id)}
                      className="crm-btn-danger mr-auto px-3 py-2 text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove design
                    </button>
                  )}
                  <button type="button" onClick={closeDesignEditor} className="crm-btn-secondary px-4 py-2 text-xs">
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={designSaving}
                    onClick={saveDesign}
                    className="crm-btn-primary px-4 py-2 text-xs"
                  >
                    {designSaving ? "Saving…" : "Save design"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {order.designs.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {order.designs.map((design) => {
              const imgPath = design.imagePath || design.design?.imagePath;
              return (
                <figure
                  key={design.id}
                  className="overflow-hidden rounded-2xl border border-[#E6E0D6] bg-white"
                >
                  {imgPath ? (
                    <img
                      src={resolveMediaUrl(imgPath)}
                      alt={design.design?.name ?? design.designName ?? "Customer design"}
                      className="h-56 w-full bg-[#FAF9F6] object-contain"
                    />
                  ) : (
                    <div className="flex h-44 flex-col items-center justify-center gap-1 bg-[#E8F5F3] text-[#0F766E]/70">
                      <Shirt className="h-8 w-8" />
                      <span className="text-xs font-medium">No image uploaded</span>
                    </div>
                  )}
                  <figcaption className="flex items-start justify-between gap-3 p-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#132A2E]">
                        {design.design?.name ?? design.designName ?? "Customer design"}
                      </p>
                      <p className="text-xs text-[#64787B]">
                        {design.design?.designNo ?? "Order-specific design"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openDesignEditor(design.id, design.designId)}
                      className="shrink-0 text-xs font-semibold text-[#0F766E] hover:underline"
                    >
                      Edit
                    </button>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        ) : (
          !editingDesignId && (
            <p className="mt-4 rounded-xl bg-[#FAF9F6] p-4 text-sm text-[#64787B]">
              No design attached yet. You can add one now or later.
            </p>
          )
        )}
      </section>

      {/* Size Breakdown */}
      <section className="crm-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="font-semibold text-[#132A2E]">Production quantity</h4>
          <Link
            to={"/production?orderId=" + order.id}
            className="text-xs font-semibold text-[#0F766E] hover:underline"
          >
            Assign / edit master work →
          </Link>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {order.sizeBreakdowns.length ? (
            order.sizeBreakdowns.map((item) => (
              <div
                key={item.id}
                className="min-w-[100px] rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] px-4 py-3 text-center"
              >
                <p className="text-[11px] font-medium uppercase tracking-wide text-[#738689]">Size</p>
                <p className="mt-0.5 text-lg font-bold text-[#132A2E] tabular-nums">{item.size}</p>
                <p className="text-xs text-[#5D7276] tabular-nums">{item.quantity} pcs</p>
              </div>
            ))
          ) : (
            <p className="text-sm text-[#64787B]">No size breakdown recorded.</p>
          )}
        </div>
        <p className="mt-4 text-sm font-semibold text-[#465B5E] tabular-nums">
          Total: {order.quantity} piece(s)
        </p>
      </section>

      {/* Payment Summary */}
      {user?.role === "ADMIN" && (
        <section className="crm-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="font-semibold text-[#132A2E]">Payment summary</h4>
            <div className="flex gap-2">
              <Link to={`/payments?orderId=${order.id}`} className="crm-btn-secondary px-3.5 py-2 text-xs">
                Record payment
              </Link>
              {order.status !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={handleCreateInvoiceClick}
                  className="crm-btn-primary px-3.5 py-2 text-xs"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Create Invoice
                </button>
              )}
            </div>
          </div>

          {linkedInvoices.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/80 bg-[#F8F2E8]/70 px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#8D6531]">
                <FileText className="h-3.5 w-3.5" />
                {linkedInvoices.length === 1
                  ? "Existing invoice:"
                  : `${linkedInvoices.length} existing invoices:`}
              </span>
              {linkedInvoices.map((inv) => (
                <Link
                  key={inv.id}
                  to={`/bills/${inv.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D8C7AE] bg-white px-2.5 py-0.5 font-semibold text-[#132A2E] tabular-nums transition hover:border-[#0F766E] hover:text-[#0F766E]"
                >
                  {inv.invoiceNo}
                  <span className="font-normal text-[#64787B]">
                    · {formatDate(inv.issuedAt)} · {formatKwd(inv.totalFils)}
                  </span>
                </Link>
              ))}
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[#FAF9F6] p-4">
              <p className="text-xs text-[#64787B]">Order value</p>
              <p className="mt-1 text-lg font-bold text-[#132A2E] tabular-nums">
                {formatKwd(order.totalAmountFils)}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-4">
              <p className="text-xs text-emerald-700">Paid</p>
              <p className="mt-1 text-lg font-bold text-emerald-800 tabular-nums">
                {formatKwd(order.paidAmountFils)}
              </p>
            </div>
            <div className={`rounded-xl p-4 ${balance > 0 ? "bg-rose-50/80" : "bg-emerald-50/70"}`}>
              <p className={`text-xs ${balance > 0 ? "text-rose-700" : "text-emerald-700"}`}>Balance</p>
              <p
                className={`mt-1 text-lg font-bold tabular-nums ${balance > 0 ? "text-rose-700" : "text-emerald-800"}`}
              >
                {formatKwd(balance)}
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFEBE4]">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${paidPct}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-[#546B6E] tabular-nums">{paidPct}% settled</span>
          </div>

          {order.payments?.length ? (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-[#EEE9E0] text-left text-xs text-[#64787B]">
                    <th className="px-2 pb-2.5 font-semibold">Date</th>
                    <th className="px-2 pb-2.5 font-semibold">Method</th>
                    <th className="px-2 pb-2.5 font-semibold">Reference</th>
                    <th className="px-2 pb-2.5 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {order.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-2 py-2.5">{formatDate(payment.receivedAt)}</td>
                      <td className="px-2 py-2.5">{humanize(payment.method)}</td>
                      <td className="px-2 py-2.5 text-[#64787B]">{payment.reference || "—"}</td>
                      <td className="px-2 py-2.5 text-right font-semibold text-emerald-700 tabular-nums">
                        {formatKwd(payment.amountFils)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 text-xs text-[#738689]">No payment transactions recorded yet.</p>
          )}
        </section>
      )}

      {/* Notes */}
      <section className="crm-card rounded-2xl p-5">
        <h4 className="font-semibold text-[#132A2E]">Order notes</h4>
        <p className="mt-2 text-sm leading-relaxed text-[#546B6E]">{order.notes || "No notes added."}</p>
      </section>

      <ConfirmModal
        open={Boolean(removeDesignId)}
        title="Remove design from order?"
        description="This detaches the design reference from the order. Library designs themselves are not deleted."
        confirmLabel="Remove design"
        tone="danger"
        onCancel={() => setRemoveDesignId(null)}
        onConfirm={() => void confirmRemoveDesign()}
      />

      {showInvoiceModal && linkedInvoices.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="existing-invoice-modal-title"
        >
          <button
            type="button"
            aria-label="Close existing invoice dialog"
            onClick={() => setShowInvoiceModal(false)}
            className="absolute inset-0 bg-[#0A2227]/45 backdrop-blur-[1px]"
          />
          <div className="relative w-full max-w-md rounded-2xl border border-[#E6E0D6] bg-white p-6 shadow-2xl crm-fade">
            <button
              type="button"
              onClick={() => setShowInvoiceModal(false)}
              aria-label="Close"
              className="absolute right-4 top-4 rounded-lg p-1 text-[#64787B] hover:bg-[#F7F5F0] hover:text-[#132A2E]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-3.5 flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8F2E8] text-[#8D6531]">
              <AlertTriangle className="h-5 w-5" />
            </div>

            <h3 id="existing-invoice-modal-title" className="text-base font-semibold text-[#132A2E]">
              {linkedInvoices.length === 1
                ? "Invoice already exists"
                : `${linkedInvoices.length} invoices already exist`}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#546B6E]">
              {linkedInvoices.length === 1
                ? `Order ${order.orderNo} already has an invoice. Open or edit it below, or create a new invoice anyway.`
                : `Order ${order.orderNo} is already linked to the invoices below. Open or edit one, or create a new invoice anyway.`}
            </p>

            {linkedInvoices.length === 1 ? (
              <>
                <div className="mt-4 rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#132A2E] tabular-nums">
                      {linkedInvoices[0].invoiceNo}
                    </span>
                    <span className="text-sm font-semibold text-[#0F766E] tabular-nums">
                      {formatKwd(linkedInvoices[0].totalFils)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#64787B]">
                    Issued {formatDate(linkedInvoices[0].issuedAt)}
                  </p>
                </div>

                <div className="mt-5 flex flex-col gap-2">
                  <Link
                    to={`/bills/${linkedInvoices[0].id}`}
                    onClick={() => setShowInvoiceModal(false)}
                    className="crm-btn-primary h-10 w-full justify-center px-4 text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open existing invoice
                  </Link>
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to={`/bills?edit=${linkedInvoices[0].id}`}
                      onClick={() => setShowInvoiceModal(false)}
                      className="crm-btn-secondary h-9 justify-center px-3 text-xs"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit existing
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setShowInvoiceModal(false);
                        navigate(`/bills?new=1&orderId=${order.id}`);
                      }}
                      className="crm-btn-secondary h-9 justify-center px-3 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create new anyway
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="mt-4 max-h-60 space-y-2 overflow-y-auto pr-1">
                  {linkedInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] px-3.5 py-2.5"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#132A2E] tabular-nums">
                          {inv.invoiceNo}
                        </p>
                        <p className="text-xs text-[#64787B] tabular-nums">
                          {formatDate(inv.issuedAt)} · {formatKwd(inv.totalFils)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/bills/${inv.id}`}
                          onClick={() => setShowInvoiceModal(false)}
                          className="crm-btn-primary h-8 px-2.5 text-[11px]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Open
                        </Link>
                        <Link
                          to={`/bills?edit=${inv.id}`}
                          onClick={() => setShowInvoiceModal(false)}
                          className="crm-btn-secondary h-8 px-2.5 text-[11px]"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInvoiceModal(false)}
                    className="crm-btn-secondary h-9 px-4 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowInvoiceModal(false);
                      navigate(`/bills?new=1&orderId=${order.id}`);
                    }}
                    className="crm-btn-primary h-9 px-4 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create new anyway
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
