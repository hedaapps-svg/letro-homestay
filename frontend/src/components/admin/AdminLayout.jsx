import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { ClipboardCheck, BedDouble, Mountain, UtensilsCrossed, ChefHat, BarChart3, Settings, Users, ExternalLink, LogOut, Menu, Tags, CalendarRange, FileText } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { Brand } from "@/components/site/Navbar";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

const NAV = [
  { to: "/admin", label: "Bookings", icon: ClipboardCheck, end: true },
  { to: "/admin/rooms", label: "Rooms & dates", icon: BedDouble },
  { to: "/admin/inventory", label: "Rates & inventory", icon: CalendarRange },
  { to: "/admin/pricing", label: "Weekend & festival prices", icon: Tags },
  { to: "/admin/tours", label: "Treks & tours", icon: Mountain },
  { to: "/admin/menu", label: "Food menu", icon: UtensilsCrossed },
  { to: "/admin/food-orders", label: "Food orders", icon: ChefHat },
  { to: "/admin/invoices", label: "Invoices", icon: FileText },
  { to: "/admin/reports", label: "Income & profit", icon: BarChart3 },
  { to: "/admin/guests", label: "Guests", icon: Users },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

const NavList = ({ onClick }) => {
  const { logout } = useApp();
  const navigate = useNavigate();
  return (
    <nav className="flex flex-col gap-1">
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} onClick={onClick} data-testid={`admin-nav-${n.to.split("/")[2] || "bookings"}`}
          className={({ isActive }) => `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${isActive ? "bg-[#e8f2ed] text-[#0e3428]" : "text-foreground/75 hover:bg-secondary"}`}>
          <n.icon className="h-4 w-4" />{n.label}
        </NavLink>
      ))}
      <div className="my-3 border-t border-border" />
      <Link to="/" className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-foreground/75 hover:bg-secondary" data-testid="admin-view-site"><ExternalLink className="h-4 w-4" />View website</Link>
      <button onClick={() => { logout(); navigate("/"); }} className="flex items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-foreground/75 hover:bg-secondary" data-testid="admin-logout-btn"><LogOut className="h-4 w-4" />Sign out</button>
    </nav>
  );
};

export default function AdminLayout() {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="hidden border-r border-border bg-white p-4 lg:block print:hidden">
        <div className="mb-6 px-2"><Brand /></div>
        <NavList />
      </aside>
      <div className="flex items-center justify-between border-b border-border bg-white px-4 py-3 lg:hidden print:hidden">
        <Brand />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger aria-label="Open admin menu" data-testid="admin-mobile-menu-btn"><Menu className="h-6 w-6" /></SheetTrigger>
          <SheetContent side="left" className="w-64 p-4"><div className="mt-6"><NavList onClick={() => setOpen(false)} /></div></SheetContent>
        </Sheet>
      </div>
      <main className="min-w-0 px-4 py-8 sm:px-8"><Outlet /></main>
    </div>
  );
}

export const PageHeader = ({ title, sub, action }) => (
  <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
    <div><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}</div>
    {action}
  </div>
);
