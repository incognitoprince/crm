import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ClipboardList,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  Plus,
  Scissors,
  Search,
  ShieldCheck,
  Store,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { getBills, getCustomers, getDesigns, getOrders } from "../services/api";
import type { Customer, Design, Invoice, Order } from "../types";
import { cn } from "../utils/cn";
import { getInitials, humanize } from "../utils/format";

type NavItem = {
  to: string;
  label: string;
  icon: ReactNode;
  group: "Workspace" | "Finance" | "Management";
};

const navItems: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-[18px] w-[18px]" />, group: "Workspace" },
  { to: "/customers", label: "Customers", icon: <Users className="h-[18px] w-[18px]" />, group: "Workspace" },
  { to: "/orders", label: "Orders", icon: <ClipboardList className="h-[18px] w-[18px]" />, group: "Workspace" },
  { to: "/production", label: "Production", icon: <Scissors className="h-[18px] w-[18px]" />, group: "Workspace" },
  { to: "/designs", label: "Design Library", icon: <ImageIcon className="h-[18px] w-[18px]" />, group: "Workspace" },
  { to: "/payments", label: "Payments", icon: <Wallet className="h-[18px] w-[18px]" />, group: "Finance" },
  { to: "/bills", label: "Bills / Invoices", icon: <FileText className="h-[18px] w-[18px]" />, group: "Finance" },
  { to: "/shops", label: "Shops", icon: <Store className="h-[18px] w-[18px]" />, group: "Management" },
  { to: "/masters", label: "Masters", icon: <UserCheck className="h-[18px] w-[18px]" />, group: "Management" },
  { to: "/users", label: "Users", icon: <ShieldCheck className="h-[18px] w-[18px]" />, group: "Management" },
];

const NAV_GROUPS: NavItem["group"][] = ["Workspace", "Finance", "Management"];

const roleDisplay: Record<string, string> = {
  ADMIN: "Owner / Admin",
  STAFF: "Shop Staff",
  INVOICE_CREATOR: "Invoice Creator",
};

export function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const searchRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, justLoggedIn } = useAuth();
  const [avatarPop, setAvatarPop] = useState(false);

  useEffect(() => {
    if (!justLoggedIn) return;
    const start = window.setTimeout(() => setAvatarPop(true), 580);
    const stop = window.setTimeout(() => setAvatarPop(false), 1150);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(stop);
    };
  }, [justLoggedIn]);

  const visibleLinks = useMemo(
    () =>
      navItems.filter(
        (link) =>
          user?.role === "ADMIN" ||
          (user?.role === "INVOICE_CREATOR"
            ? link.to === "/bills"
            : !["/dashboard", "/payments", "/bills", "/users"].includes(link.to)),
      ),
    [user?.role],
  );

  useEffect(() => {
    const term = search.trim();
    if (!term) {
      setCustomers([]);
      setOrders([]);
      setDesigns([]);
      setInvoices([]);
      setSearchError("");
      setSearchBusy(false);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      setSearchBusy(true);
      setSearchError("");
      try {
        const canSearchCustomers = user?.role !== "INVOICE_CREATOR";
        const canSearchOrders = user?.role !== "INVOICE_CREATOR";
        const canSearchDesigns = user?.role !== "INVOICE_CREATOR";
        const canSearchInvoices = user?.role === "ADMIN" || user?.role === "INVOICE_CREATOR";
        const [c, o, d, b] = await Promise.all([
          canSearchCustomers ? getCustomers(term) : Promise.resolve({ data: [] as Customer[] }),
          canSearchOrders ? getOrders() : Promise.resolve({ data: [] as Order[] }),
          canSearchDesigns ? getDesigns() : Promise.resolve({ data: [] as Design[] }),
          canSearchInvoices ? getBills() : Promise.resolve({ data: [] as Invoice[] }),
        ]);
        if (!active) return;
        const q = term.toLocaleLowerCase();
        setCustomers(
          c.data
            .filter((x) => [x.name, x.phone, x.customerNo].some((v) => (v ?? "").toLocaleLowerCase().includes(q)))
            .slice(0, 5),
        );
        setOrders(
          o.data
            .filter((x) =>
              [x.orderNo, x.customer?.name, x.customer?.phone, x.status].some((v) =>
                (v ?? "").toString().toLocaleLowerCase().includes(q),
              ),
            )
            .slice(0, 5),
        );
        setDesigns(
          d.data
            .filter((x) =>
              [x.designNo, x.name, x.garment, x.customer?.name].some((v) =>
                (v ?? "").toString().toLocaleLowerCase().includes(q),
              ),
            )
            .slice(0, 5),
        );
        setInvoices(
          b.data
            .filter((x) =>
              [x.invoiceNo, x.customer?.name, x.subject].some((v) =>
                (v ?? "").toString().toLocaleLowerCase().includes(q),
              ),
            )
            .slice(0, 5),
        );
      } catch (e) {
        if (active) setSearchError(e instanceof Error ? e.message : "Search is unavailable");
      } finally {
        if (active) setSearchBusy(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, user?.role]);

  useEffect(() => {
    setSearch("");
    setSearchOpen(false);
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  const searchGroups = useMemo(
    () =>
      [
        {
          label: "Customers",
          items: customers.map((x) => ({
            id: x.id,
            title: x.name,
            subtitle: [x.customerNo, x.phone].filter(Boolean).join(" · "),
            to: "/customers/" + x.id,
          })),
        },
        {
          label: "Orders",
          items: orders.map((x) => ({
            id: x.id,
            title: x.orderNo,
            subtitle: x.customer.name + " · " + humanize(x.status),
            to: "/orders/" + x.id,
          })),
        },
        {
          label: "Designs",
          items: designs.map((x) => ({
            id: x.id,
            title: x.designNo + " · " + (x.name || x.garment),
            subtitle: x.customer?.name ?? "Design Library",
            to: x.customerId ? "/designs?customerId=" + x.customerId : "/designs",
          })),
        },
        {
          label: "Invoices",
          items: invoices.map((x) => ({
            id: x.id,
            title: x.invoiceNo,
            subtitle: x.customer?.name ?? "Invoice",
            to: "/bills/" + x.id,
          })),
        },
      ].filter((group) => group.items.length),
    [customers, orders, designs, invoices],
  );

  const allSearchItems = searchGroups.flatMap((group) => group.items);

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setSearchOpen(false);
      return;
    }
    if (event.key === "Enter" && allSearchItems[0]) {
      navigate(allSearchItems[0].to);
      setSearchOpen(false);
    }
  }

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  function renderNavGroups(compact: boolean, onNavigate?: () => void) {
    return NAV_GROUPS.map((group) => {
      const items = visibleLinks.filter((item) => item.group === group);
      if (!items.length) return null;
      return (
        <div key={group}>
          {!compact && (
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8FB3B8]/80">
              {group}
            </p>
          )}
          <div className="space-y-0.5">
            {items.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                title={compact ? link.label : undefined}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all",
                    compact && "justify-center px-0",
                    isActive
                      ? "bg-white/[0.14] text-white shadow-[inset_3px_0_0_#C2955B]"
                      : "text-[#B6D0D4] hover:bg-white/[0.08] hover:text-white",
                  )
                }
              >
                <span className="flex shrink-0 items-center justify-center">{link.icon}</span>
                {!compact && <span className="truncate">{link.label}</span>}
              </NavLink>
            ))}
          </div>
        </div>
      );
    });
  }

  return (
    <div
      className={cn(
        "min-h-screen bg-[#F7F5F0] lg:grid lg:transition-[grid-template-columns] lg:duration-200",
        sidebarCollapsed ? "lg:grid-cols-[76px_1fr]" : "lg:grid-cols-[248px_1fr]",
      )}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden min-h-screen bg-gradient-to-b from-[#10343B] via-[#0D2B31] to-[#0A2227] text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div
          className={cn(
            "flex items-center gap-3 border-b border-white/10 py-5",
            sidebarCollapsed ? "justify-center px-3" : "px-4",
          )}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white shadow-sm">
            <Scissors className="h-5 w-5" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-bold tracking-tight text-white">Tailoring CRM</h1>
              <p className="mt-0.5 truncate text-[11px] text-[#9CC0C5]">Tailor Shop Management</p>
            </div>
          )}
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
          {renderNavGroups(sidebarCollapsed)}
        </nav>

        <div className="border-t border-white/10 px-4 py-4">
          {!sidebarCollapsed ? (
            <div className="rounded-xl bg-white/[0.06] px-3.5 py-3">
              <p className="text-[11px] font-semibold text-white/90">
                {user?.role === "ADMIN" ? "Owner Workspace" : roleDisplay[user?.role ?? "STAFF"]}
              </p>
              <p className="mt-0.5 text-[11px] text-[#8FB3B8]">Kuwait · KWD Billing</p>
            </div>
          ) : (
            <div className="flex justify-center">
              <span className="text-[10px] font-semibold tracking-wider text-[#8FB3B8]">KWD</span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-[#0A2227]/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative flex h-full w-[280px] max-w-[85vw] flex-col bg-gradient-to-b from-[#10343B] via-[#0D2B31] to-[#0A2227] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10">
                  <Scissors className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-lg font-bold tracking-tight">Tailoring CRM</h1>
                  <p className="text-[11px] text-[#9CC0C5]">Tailor Shop Management</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
              {renderNavGroups(false, () => setMobileMenuOpen(false))}
            </nav>
            <div className="border-t border-white/10 px-5 py-4">
              <p className="text-xs font-medium text-white/90">{user?.name ?? "User"}</p>
              <p className="mt-0.5 text-[11px] text-[#8FB3B8]">
                {roleDisplay[user?.role ?? "STAFF"]} · KWD
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="sticky top-0 z-40 flex h-[68px] items-center gap-2.5 border-b border-[#E6E0D6] bg-white/95 px-4 shadow-[0_1px_6px_rgba(16,52,59,0.03)] backdrop-blur sm:gap-3.5 sm:px-6">
          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#132A2E] hover:bg-[#F7F5F0] lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <button
            type="button"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#465B5E] transition hover:bg-[#F7F5F0] hover:text-[#132A2E] lg:flex"
          >
            <PanelLeft className="h-[18px] w-[18px]" />
          </button>

          <div ref={searchRef} className="relative max-w-[480px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#738689]" />
            <input
              aria-label="Global search"
              aria-expanded={searchOpen}
              aria-controls="global-search-results"
              role="combobox"
              aria-autocomplete="list"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => search.trim() && setSearchOpen(true)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search customers, orders, designs, invoices…"
              className="h-10 w-full rounded-xl border border-[#E6E0D6] bg-[#FAF9F6] pl-9 pr-4 text-sm text-[#132A2E] outline-none transition placeholder:text-[#849598] focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/15"
            />
            {searchOpen && search.trim() && (
              <div
                id="global-search-results"
                role="listbox"
                className="absolute left-0 right-0 top-12 z-50 max-h-[min(70vh,460px)] overflow-y-auto rounded-2xl border border-[#E6E0D6] bg-white p-2 shadow-xl"
              >
                {searchBusy && <p className="px-3 py-2 text-xs text-[#64787B]">Searching…</p>}
                {searchError && <p className="px-3 py-2 text-xs text-rose-600">{searchError}</p>}
                {!searchBusy && !searchError && searchGroups.length === 0 && (
                  <p className="px-3 py-3 text-sm text-[#64787B]">No matching records found.</p>
                )}
                {searchGroups.map((group) => (
                  <section key={group.label} className="py-1">
                    <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8D6531]">
                      {group.label}
                    </p>
                    {group.items.map((item) => (
                      <Link
                        key={item.id}
                        role="option"
                        aria-selected="false"
                        to={item.to}
                        onClick={() => {
                          setSearch("");
                          setSearchOpen(false);
                        }}
                        className="block rounded-xl px-3 py-2 transition hover:bg-[#E8F5F3]/70 focus:bg-[#E8F5F3]"
                      >
                        <span className="block truncate text-sm font-medium text-[#132A2E]">
                          {item.title}
                        </span>
                        <span className="block truncate text-xs text-[#64787B]">{item.subtitle}</span>
                      </Link>
                    ))}
                  </section>
                ))}
                {!searchBusy && allSearchItems.length > 0 && (
                  <p className="border-t border-[#EEE9E0] px-3 pt-2 text-[10px] text-[#849598]">
                    Press Enter to open the first result · Esc to close
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {user?.role !== "INVOICE_CREATOR" && (
              <Link
                to="/orders/new"
                className="crm-btn-primary hidden h-9 px-3.5 text-xs md:inline-flex"
              >
                <Plus className="h-3.5 w-3.5" />
                New Order
              </Link>
            )}

            <div className="hidden h-7 w-px bg-[#E6E0D6] sm:block" />

            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={userMenuOpen}
                onClick={() => setUserMenuOpen((open) => !open)}
                className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 transition hover:bg-[#F7F5F0]"
              >
                <div
                  data-profile-avatar
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-full bg-[#0F766E] text-xs font-bold text-white shadow-sm",
                    avatarPop && "avatar-absorb-pop",
                  )}
                >
                  {getInitials(user?.name)}
                </div>
                <div className="hidden text-left leading-tight sm:block">
                  <p className="max-w-[140px] truncate text-sm font-semibold text-[#132A2E]">
                    {user?.name ?? "User"}
                  </p>
                  <p className="text-[11px] text-[#64787B]">
                    {roleDisplay[user?.role ?? "STAFF"]}
                  </p>
                </div>
                <ChevronDown className="hidden h-4 w-4 text-[#64787B] sm:block" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 top-12 z-50 w-52 rounded-2xl border border-[#E6E0D6] bg-white p-1.5 shadow-xl crm-fade">
                  <div className="mb-1 border-b border-[#EEE9E0] px-3 py-2">
                    <p className="truncate text-sm font-semibold text-[#132A2E]">
                      {user?.name ?? "User"}
                    </p>
                    <p className="text-xs text-[#64787B]">{roleDisplay[user?.role ?? "STAFF"]}</p>
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden px-4 py-5 sm:px-6 lg:px-7 lg:py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
