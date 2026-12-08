import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { Toaster } from "@/components/ui/sonner";
import { AppProvider, useApp } from "@/context/AppContext";
import PublicLayout from "@/components/site/PublicLayout";
import AdminLayout from "@/components/admin/AdminLayout";
import { AdminRooms, AdminTours, AdminMenu } from "@/components/admin/CatalogAdmin";
import Home from "@/pages/Home";
import { RoomsPage, ToursPage } from "@/pages/ListPages";
import RoomDetail from "@/pages/RoomDetail";
import TourDetail from "@/pages/TourDetail";
import MenuPage from "@/pages/Menu";
import { Login, Register } from "@/pages/Auth";
import Account from "@/pages/Account";
import Payment from "@/pages/Payment";
import OrderFood from "@/pages/OrderFood";
import Invoice from "@/pages/Invoice";
import AdminBookings from "@/pages/admin/AdminBookings";
import AdminFoodOrders from "@/pages/admin/AdminFoodOrders";
import AdminReports from "@/pages/admin/AdminReports";
import AdminSettings, { AdminGuests } from "@/pages/admin/AdminSettings";
import AdminPricing from "@/pages/admin/AdminPricing";
import AdminInventory from "@/pages/admin/AdminInventory";
import AdminInvoices from "@/pages/admin/AdminInvoices";
import TermsPage from "@/pages/Terms";

const RequireAuth = ({ children, admin }) => {
  const { user, authLoading } = useApp();
  const loc = useLocation();
  if (authLoading) return <div className="h-screen" />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (admin && user.role !== "admin") return <Navigate to="/account" replace />;
  return children;
};

const NotFound = () => <div className="px-5 py-24 text-center" data-testid="not-found"><h1 className="font-display text-4xl font-semibold">Page not found</h1></div>;

function App() {
  return (
    <HelmetProvider>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={<Home />} />
              <Route path="rooms" element={<RoomsPage />} />
              <Route path="rooms/:slug" element={<RoomDetail />} />
              <Route path="tours" element={<ToursPage />} />
              <Route path="tours/:slug" element={<TourDetail />} />
              <Route path="menu" element={<MenuPage />} />
              <Route path="terms" element={<TermsPage />} />
              <Route path="login" element={<Login />} />
              <Route path="register" element={<Register />} />
              <Route path="account" element={<RequireAuth><Account /></RequireAuth>} />
              <Route path="pay/:id" element={<RequireAuth><Payment /></RequireAuth>} />
              <Route path="order-food" element={<RequireAuth><OrderFood /></RequireAuth>} />
              <Route path="invoice/:id" element={<RequireAuth><Invoice /></RequireAuth>} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="admin" element={<RequireAuth admin><AdminLayout /></RequireAuth>}>
              <Route index element={<AdminBookings />} />
              <Route path="rooms" element={<AdminRooms />} />
              <Route path="pricing" element={<AdminPricing />} />
              <Route path="inventory" element={<AdminInventory />} />
              <Route path="invoices" element={<AdminInvoices />} />
              <Route path="invoices/:id" element={<Invoice />} />
              <Route path="tours" element={<AdminTours />} />
              <Route path="menu" element={<AdminMenu />} />
              <Route path="food-orders" element={<AdminFoodOrders />} />
              <Route path="reports" element={<AdminReports />} />
              <Route path="guests" element={<AdminGuests />} />
              <Route path="settings" element={<AdminSettings />} />
            </Route>
          </Routes>
        </BrowserRouter>
        <Toaster position="top-center" richColors />
      </AppProvider>
    </HelmetProvider>
  );
}

export default App;
