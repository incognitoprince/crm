import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./layouts/AppLayout";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { LoadingState } from "./components/LoadingState";
import { LoginIntoProfileOverlay } from "./components/LoginIntoProfileOverlay";

// Lazy-load route pages so heavy libraries (e.g. jspdf/html2canvas on invoices)
// never slow down or block the initial Dashboard load.
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const LoginPage = lazy(() =>
  import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const CustomersPage = lazy(() =>
  import("./pages/CustomersPage").then((m) => ({ default: m.CustomersPage })),
);
const CustomerDetailPage = lazy(() =>
  import("./pages/CustomerDetailPage").then((m) => ({ default: m.CustomerDetailPage })),
);
const OrdersPage = lazy(() =>
  import("./pages/OrdersPage").then((m) => ({ default: m.OrdersPage })),
);
const NewOrderPage = lazy(() =>
  import("./pages/NewOrderPage").then((m) => ({ default: m.NewOrderPage })),
);
const OrderDetailPage = lazy(() =>
  import("./pages/OrderDetailPage").then((m) => ({ default: m.OrderDetailPage })),
);
const ShopsPage = lazy(() =>
  import("./pages/ShopsPage").then((m) => ({ default: m.ShopsPage })),
);
const MastersPage = lazy(() =>
  import("./pages/MastersPage").then((m) => ({ default: m.MastersPage })),
);
const DesignsPage = lazy(() =>
  import("./pages/DesignsPage").then((m) => ({ default: m.DesignsPage })),
);
const ProductionPage = lazy(() =>
  import("./pages/ProductionPage").then((m) => ({ default: m.ProductionPage })),
);
const BillsRoute = lazy(() =>
  import("./pages/BillsRoute").then((m) => ({ default: m.BillsRoute })),
);
const BillPage = lazy(() =>
  import("./pages/BillPage").then((m) => ({ default: m.BillPage })),
);
const PaymentsPage = lazy(() =>
  import("./pages/PaymentsPage").then((m) => ({ default: m.PaymentsPage })),
);
const NotFoundPage = lazy(() =>
  import("./pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage })),
);
const UsersPage = lazy(() =>
  import("./pages/UsersPage").then((m) => ({ default: m.UsersPage })),
);

function RouteFallback() {
  return <LoadingState label="Loading page…" />;
}

function ProtectedRoutes() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#F7F5F0] text-sm text-[#546B6E]">
        <div className="flex flex-col items-center gap-3">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-[#0F766E]/20 border-t-[#0F766E]" />
          <span>Loading Tailoring CRM…</span>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route
            index
            element={
              <Navigate
                to={
                  user.role === "ADMIN"
                    ? "/dashboard"
                    : user.role === "INVOICE_CREATOR"
                      ? "/bills"
                      : "/orders"
                }
                replace
              />
            }
          />
          <Route
            path="dashboard"
            element={user.role === "ADMIN" ? <DashboardPage /> : <Navigate to="/orders" replace />}
          />
          <Route
            path="customers"
            element={
              user.role === "INVOICE_CREATOR" ? <Navigate to="/bills" replace /> : <CustomersPage />
            }
          />
          <Route
            path="customers/:id"
            element={
              user.role === "INVOICE_CREATOR" ? (
                <Navigate to="/bills" replace />
              ) : (
                <CustomerDetailPage />
              )
            }
          />
          <Route
            path="orders"
            element={
              user.role === "INVOICE_CREATOR" ? <Navigate to="/bills" replace /> : <OrdersPage />
            }
          />
          <Route
            path="orders/new"
            element={
              user.role === "INVOICE_CREATOR" ? <Navigate to="/bills" replace /> : <NewOrderPage />
            }
          />
          <Route
            path="orders/:id"
            element={
              user.role === "INVOICE_CREATOR" ? <Navigate to="/bills" replace /> : <OrderDetailPage />
            }
          />
          <Route
            path="shops"
            element={
              user.role === "INVOICE_CREATOR" ? <Navigate to="/bills" replace /> : <ShopsPage />
            }
          />
          <Route
            path="masters"
            element={
              user.role === "INVOICE_CREATOR" ? <Navigate to="/bills" replace /> : <MastersPage />
            }
          />
          <Route
            path="designs"
            element={
              user.role === "INVOICE_CREATOR" ? <Navigate to="/bills" replace /> : <DesignsPage />
            }
          />
          <Route
            path="production"
            element={
              user.role === "INVOICE_CREATOR" ? <Navigate to="/bills" replace /> : <ProductionPage />
            }
          />
          <Route
            path="bills"
            element={
              user.role === "ADMIN" || user.role === "INVOICE_CREATOR" ? (
                <BillsRoute />
              ) : (
                <Navigate to="/orders" replace />
              )
            }
          />
          <Route
            path="bills/:id"
            element={
              user.role === "ADMIN" || user.role === "INVOICE_CREATOR" ? (
                <BillPage />
              ) : (
                <Navigate to="/orders" replace />
              )
            }
          />
          <Route
            path="payments"
            element={user.role === "ADMIN" ? <PaymentsPage /> : <Navigate to="/orders" replace />}
          />
          <Route
            path="users"
            element={user.role === "ADMIN" ? <UsersPage /> : <Navigate to="/orders" replace />}
          />
          <Route
            path="home"
            element={
              <Navigate to={user.role === "INVOICE_CREATOR" ? "/bills" : "/orders"} replace />
            }
          />
          <Route
            path="overview"
            element={
              <Navigate
                to={
                  user.role === "ADMIN"
                    ? "/dashboard"
                    : user.role === "INVOICE_CREATOR"
                      ? "/bills"
                      : "/orders"
                }
                replace
              />
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

function AppContent() {
  const { user, justLoggedIn, clearJustLoggedIn } = useAuth();
  return (
    <>
      <Suspense
        fallback={
          <div className="grid min-h-screen place-items-center bg-[#F7F5F0] text-sm text-[#546B6E]">
            <span className="h-7 w-7 animate-spin rounded-full border-2 border-[#0F766E]/20 border-t-[#0F766E]" />
          </div>
        }
      >
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<ProtectedRoutes />} />
        </Routes>
      </Suspense>
      {justLoggedIn && user && (
        <LoginIntoProfileOverlay username={user.name} onDone={clearJustLoggedIn} />
      )}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
