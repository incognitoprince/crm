import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./layouts/AppLayout";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { LoadingState } from "./components/LoadingState";
import { LoginIntoProfileOverlay } from "./components/LoginIntoProfileOverlay";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { CustomersPage } from "./pages/CustomersPage";
import { CustomerDetailPage } from "./pages/CustomerDetailPage";
import { OrdersPage } from "./pages/OrdersPage";
import { NewOrderPage } from "./pages/NewOrderPage";
import { OrderDetailPage } from "./pages/OrderDetailPage";
import { ShopsPage } from "./pages/ShopsPage";
import { MastersPage } from "./pages/MastersPage";
import { DesignsPage } from "./pages/DesignsPage";
import { ProductionPage } from "./pages/ProductionPage";
import { BillsRoute } from "./pages/BillsRoute";
import { PaymentsPage } from "./pages/PaymentsPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { UsersPage } from "./pages/UsersPage";

// Keep normal workspace pages bundled for instant navigation without flashing a
// loading screen or unmounting the sidebar/header. Only lazy-load BillPage so
// heavy PDF libraries (jspdf/html2canvas) stay out of the main bundle.
const BillPage = lazy(() =>
  import("./pages/BillPage").then((m) => ({ default: m.BillPage })),
);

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
              <Suspense fallback={<LoadingState label="Loading invoice…" />}>
                <BillPage />
              </Suspense>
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
  );
}

function AppContent() {
  const { user, justLoggedIn, clearJustLoggedIn } = useAuth();
  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<ProtectedRoutes />} />
      </Routes>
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
