import type { Customer, CustomerDetail, DashboardSummary, HealthResponse, Measurement, Order, Payment, PaymentMethod, Shop, GarmentType, Master, Design, ProductionOrder, OrderDesign, MasterAssignment, Garment, Invoice, InvoiceLine, AuthUser } from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

// Browser deployments use their own origin for private uploaded media so the
// authenticated session cookie is sent. Capacitor's HTTPS localhost WebView keeps
// using the public API host unless a specific API base URL is configured.
export function resolveMediaUrl(path?: string | null): string {
  if (!path) return "";
  const isNativeWebView = typeof window !== "undefined"
    && window.location.protocol === "https:"
    && window.location.hostname === "localhost";
  const apiBase = API_BASE || (isNativeWebView
    ? "https://tailorshopcrm.com"
    : typeof window !== "undefined" ? window.location.origin : "https://tailorshopcrm.com");
  try {
    const parsed = new URL(path, apiBase);
    if (["localhost", "127.0.0.1", "backend", "frontend"].includes(parsed.hostname)) {
      const publicApi = new URL(apiBase);
      parsed.protocol = publicApi.protocol;
      parsed.host = publicApi.host;
    }
    return parsed.toString();
  } catch {
    return path;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (!(options?.body instanceof FormData) && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const response = await fetch(API_BASE + path, { ...options, headers, credentials: "include" });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message ?? "Request failed (" + response.status + ")");
  return body as T;
}

export function getHealth() { return request<HealthResponse>("/api/health"); }
export function getDashboardSummary() { return request<{ data: DashboardSummary }>("/api/dashboard/summary"); }
export function getCustomers(q = "") { return request<{ data: Customer[] }>("/api/customers" + (q ? "?q=" + encodeURIComponent(q) : "")); }
export function getCustomer(id: string) { return request<{ data: CustomerDetail }>("/api/customers/" + id); }
export function createCustomer(data: { name: string; phone: string; email?: string; address?: string; notes?: string; shopId?: string | null }) { return request<{ data: Customer }>("/api/customers", { method: "POST", body: JSON.stringify(data) }); }
export function updateCustomer(id: string, data: { name?: string; phone?: string; email?: string; address?: string; notes?: string; shopId?: string | null }) { return request<{ data: Customer }>("/api/customers/" + id, { method: "PATCH", body: JSON.stringify(data) }); }
export function deactivateCustomer(id: string) { return request<void>("/api/customers/" + id, { method: "DELETE" }); }

export function getShops() { return request<{ data: Shop[] }>("/api/shops"); }
export function createShop(data: { name: string; area: string; phone?: string; whatsapp?: string; email?: string; arabicName?: string; englishName?: string; address?: string; logoUrl?: string }) { return request<{ data: Shop }>("/api/shops", { method: "POST", body: JSON.stringify(data) }); }
export function uploadShopLogo(id: string, file: File) { const body = new FormData(); body.append("image", file); return request<{ data: Shop }>(`/api/shops/${id}/logo`, { method: "POST", body }); }
export function updateShop(id: string, data: { name?: string; area?: string; phone?: string | null; whatsapp?: string | null; email?: string | null; arabicName?: string | null; englishName?: string | null; address?: string | null; logoUrl?: string | null }) { return request<{ data: Shop }>("/api/shops/" + id, { method: "PATCH", body: JSON.stringify(data) }); }

export function getGarments() { return request<{ data: Garment[] }>("/api/garments"); }
export function createGarment(data: { name: string }) { return request<{ data: Garment }>("/api/garments", { method: "POST", body: JSON.stringify(data) }); }
export function updateGarment(id: string, data: { name?: string; active?: boolean }) { return request<{ data: Garment }>("/api/garments/" + id, { method: "PATCH", body: JSON.stringify(data) }); }

export function getOrders() { return request<{ data: Order[] }>("/api/orders"); }
export function getOrder(id: string) { return request<{ data: Order }>("/api/orders/" + id); }
export function createOrder(data: { customerId: string; shopId?: string | null; garment: GarmentType; description: string; quantity: number; totalAmountFils?: number; paidAmountFils?: number; paymentMethod?: PaymentMethod; orderDate?: string; deliveryDate?: string | null; notes?: string | null; sizeBreakdowns: Array<{ size: string; quantity: number }> }) { return request<{ data: Order }>("/api/orders", { method: "POST", body: JSON.stringify(data) }); }
export function updateOrder(id: string, data: { shopId?: string | null; garment?: GarmentType; description?: string; quantity?: number; orderDate?: string; deliveryDate?: string | null; notes?: string | null; sizeBreakdowns?: Array<{ size: string; quantity: number }> }) { return request<{ data: Order }>("/api/orders/" + id, { method: "PATCH", body: JSON.stringify(data) }); }
export function updateOrderStatus(id: string, status: Order["status"]) { return request<{ data: Order }>("/api/orders/" + id + "/status", { method: "PATCH", body: JSON.stringify({ status }) }); }

export function uploadOrderReferenceImage(orderId: string, file: File) {
  const body = new FormData();
  body.append("image", file);
  return request<{ data: Order["referenceImages"][number] }>("/api/orders/" + orderId + "/reference-images", { method: "POST", body });
}

export function saveMeasurement(data: { customerId: string; garment: GarmentType; profileName: string; values: Record<string, number>; notes?: string | null }) { return request<{ data: Measurement }>("/api/measurements", { method: "POST", body: JSON.stringify(data) }); }
export function deleteMeasurement(id: string) { return request<void>("/api/measurements/" + id, { method: "DELETE" }); }

export function getMasters(shopId = "") { return request<{ data: Master[] }>("/api/masters" + (shopId ? "?shopId=" + encodeURIComponent(shopId) : "")); }
export function createMaster(data: { name: string; phone?: string; shopId: string }) { return request<{ data: Master }>("/api/masters", { method: "POST", body: JSON.stringify(data) }); }
export function updateMaster(id: string, data: { name?: string; phone?: string | null; shopId?: string; active?: boolean }) { return request<{ data: Master }>("/api/masters/" + id, { method: "PATCH", body: JSON.stringify(data) }); }

export function getDesigns(garment = "", customerId = "") { const params = new URLSearchParams(); if (garment) params.set("garment", garment); if (customerId) params.set("customerId", customerId); const query = params.toString(); return request<{ data: Design[] }>("/api/designs" + (query ? "?" + query : "")); }
export function createDesign(data: { designNo: string; name: string; garment: GarmentType; customerId?: string | null; description?: string }) { return request<{ data: Design }>("/api/designs", { method: "POST", body: JSON.stringify(data) }); }
export function updateDesign(id: string, data: { designNo?: string; name?: string; garment?: GarmentType; customerId?: string | null; description?: string | null; active?: boolean }) { return request<{ data: Design }>("/api/designs/" + id, { method: "PATCH", body: JSON.stringify(data) }); }
export function uploadDesignImage(id: string, file: File) { const body = new FormData(); body.append("image", file); return request<{ data: Design }>("/api/designs/" + id + "/image", { method: "POST", body }); }

export function getProductionOrder(orderId: string) { return request<{ data: ProductionOrder }>("/api/production/orders/" + orderId); }
export function linkDesignToOrder(orderId: string, designId: string, notes?: string) {
  return request<{ data: OrderDesign }>("/api/production/orders/" + orderId + "/designs", { method: "POST", body: JSON.stringify({ designId, notes }) });
}
export function createOrderDesign(orderId: string, data: { designId?: string; file?: File; notes?: string }) {
  const body = new FormData();
  if (data.designId) body.append("designId", data.designId);
  if (data.notes) body.append("notes", data.notes);
  if (data.file) body.append("image", data.file);
  return request<{ data: OrderDesign }>("/api/production/orders/" + orderId + "/designs", { method: "POST", body });
}
export function updateOrderDesign(orderId: string, orderDesignId: string, data: { designId?: string; file?: File; notes?: string }) {
  const body = new FormData();
  if (data.designId) body.append("designId", data.designId);
  if (data.notes) body.append("notes", data.notes);
  if (data.file) body.append("image", data.file);
  return request<{ data: OrderDesign }>("/api/production/orders/" + orderId + "/designs/" + orderDesignId, { method: "PATCH", body });
}
export function deleteOrderDesign(orderId: string, orderDesignId: string) {
  return request<void>("/api/production/orders/" + orderId + "/designs/" + orderDesignId, { method: "DELETE" });
}
export function createOrderAssignment(orderId: string, data: { masterId: string; size: string; quantity: number; notes?: string }) { return request<{ data: MasterAssignment }>("/api/production/orders/" + orderId + "/assignments", { method: "POST", body: JSON.stringify(data) }); }
export function createMasterAssignment(orderDesignId: string, data: { masterId: string; size: string; quantity: number; notes?: string }) { return request<{ data: MasterAssignment }>("/api/production/order-designs/" + orderDesignId + "/assignments", { method: "POST", body: JSON.stringify(data) }); }
export function updateMasterAssignment(id: string, data: { masterId?: string; quantity?: number; notes?: string | null }) { return request<{ data: MasterAssignment }>("/api/production/assignments/" + id, { method: "PATCH", body: JSON.stringify(data) }); }
export function startMasterAssignment(id: string) { return request<{ data: MasterAssignment }>("/api/production/assignments/" + id + "/start", { method: "PATCH" }); }
export function completeMasterAssignment(id: string) { return request<{ data: MasterAssignment }>("/api/production/assignments/" + id + "/complete", { method: "PATCH" }); }
export function deleteMasterAssignment(id: string) { return request<void>("/api/production/assignments/" + id, { method: "DELETE" }); }

export function getPayments(orderId = "", invoiceId = "") {
  const params = new URLSearchParams();
  if (orderId) params.set("orderId", orderId);
  if (invoiceId) params.set("invoiceId", invoiceId);
  const qs = params.toString();
  return request<{ data: Payment[] }>("/api/payments" + (qs ? "?" + qs : ""));
}
export function createPayment(data: { invoiceId?: string; orderId?: string; amountFils: number; method: PaymentMethod; reference?: string; notes?: string; receivedAt?: string }) { return request<{ data: Payment }>("/api/payments", { method: "POST", body: JSON.stringify(data) }); }
export function deletePayment(id: string) { return request<void>("/api/payments/" + id, { method: "DELETE" }); }


export type BillPayload = { invoiceNo?: string; issuedAt?: string; shopId: string; customerId: string; subject?: string; modelNo?: string; notes?: string; rawMaterialImagePath?: string | null; rawMaterialDetails?: string | null; rawMaterialPriceFils?: number | null; lines: Array<{ orderId?: string; orderNo?: string; imagePath?: string; description: string; sizeBreakdowns?: Array<{ size: string; quantity: number }>; quantity: number; unitPriceFils: number }> };
export function getBills() { return request<{ data: Invoice[] }>("/api/bills"); }
export function getBill(id: string) { return request<{ data: Invoice }>("/api/bills/" + id); }
export function createBill(data: BillPayload) { return request<{ data: Invoice }>("/api/bills", { method: "POST", body: JSON.stringify(data) }); }
export function updateBill(id: string, data: BillPayload) { return request<{ data: Invoice }>("/api/bills/" + id, { method: "PATCH", body: JSON.stringify(data) }); }
export function updateBillAmounts(id: string, data: { totalFils?: number; paidAmountFils?: number; note?: string }) { return request<{ data: Invoice }>(`/api/bills/${id}/amounts`, { method: "PATCH", body: JSON.stringify(data) }); }
export function uploadInvoiceLineImage(invoiceId: string, lineId: string, file: File) { const body = new FormData(); body.append("image", file); return request<{ data: InvoiceLine }>(`/api/bills/${invoiceId}/lines/${lineId}/image`, { method: "POST", body }); }
export function uploadInvoiceModelImage(invoiceId: string, file: File) { const body = new FormData(); body.append("image", file); return request<{ data: Invoice }>("/api/bills/" + invoiceId + "/model-image", { method: "POST", body }); }
export function uploadInvoiceRawMaterialImage(invoiceId: string, file: File) { const body = new FormData(); body.append("image", file); return request<{ data: Invoice }>("/api/bills/" + invoiceId + "/raw-material-image", { method: "POST", body }); }


export function login(username: string, password: string, rememberMe = true) { return request<{ data: { user: AuthUser } }>("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password, rememberMe }) }); }
export function getMe() { return request<{ data: AuthUser }>("/api/auth/me"); }
export function logout() { return request<void>("/api/auth/logout", { method: "POST" }); }

export interface ManagedUser { id: string; name: string; username: string; email?: string | null; role: "ADMIN" | "STAFF" | "INVOICE_CREATOR"; active: boolean; createdAt: string; }
export function getUsers() { return request<{data: ManagedUser[]}>("/api/users"); }
export function createUser(data:{name:string;username:string;password:string;role:"ADMIN"|"STAFF"|"INVOICE_CREATOR"}) { return request<{data:ManagedUser}>("/api/users",{method:"POST",body:JSON.stringify(data)}); }
export function updateUser(id:string,data:{name?:string;active?:boolean;password?:string}) { return request<{data:ManagedUser}>("/api/users/"+id,{method:"PATCH",body:JSON.stringify(data)}); }

export function deleteUser(id:string) { return request<void>("/api/users/"+id, { method: "DELETE" }); }
