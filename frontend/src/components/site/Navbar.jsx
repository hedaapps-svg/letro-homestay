import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Menu, X, User, LogOut, LayoutDashboard } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { imgUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";

const LINKS = [
  { to: "/rooms", label: "Rooms" },
  { to: "/tours", label: "Treks & Tours" },
  { to: "/menu", label: "Farm Food" },
  { to: "/#location", label: "Location" },
];

export const Brand = ({ light }) => {
  const { settings } = useApp();
  return (
    <Link to="/" data-testid="brand-home-link" className="flex items-center gap-2.5">
      {settings?.logo ? (
        <img src={imgUrl(settings.logo)} alt={`${settings.name} logo`} className="h-9 w-9 rounded-full object-cover" />
      ) : (
        <span className="grid h-9 w-9 place-items-center rounded-full bg-primary font-display text-lg text-white">L</span>
      )}
      <span className={`font-display text-xl font-semibold tracking-tight ${light ? "text-white" : "text-foreground"}`}>{settings?.name || "Letro Farmstay"}</span>
    </Link>
  );
};

const AccountButtons = ({ onDone }) => {
  const { user, logout } = useApp();
  const navigate = useNavigate();
  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Button variant="ghost" asChild data-testid="nav-login-btn"><Link to="/login" onClick={onDone}>Sign in</Link></Button>
        <Button asChild data-testid="nav-register-btn"><Link to="/register" onClick={onDone}>Create account</Link></Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      {user.role === "admin" ? (
        <Button variant="outline" asChild data-testid="nav-admin-btn"><Link to="/admin" onClick={onDone}><LayoutDashboard className="mr-1.5 h-4 w-4" />Admin</Link></Button>
      ) : (
        <Button variant="outline" asChild data-testid="nav-account-btn"><Link to="/account" onClick={onDone}><User className="mr-1.5 h-4 w-4" />My bookings</Link></Button>
      )}
      <Button variant="ghost" size="icon" aria-label="Sign out" data-testid="nav-logout-btn" onClick={() => { logout(); onDone?.(); navigate("/"); }}>
        <LogOut className="h-4 w-4" />
      </Button>
    </div>
  );
};

export const Navbar = () => {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white/95 print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8">
        <Brand />
        <nav className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} data-testid={`nav-link-${l.label.toLowerCase().split(" ")[0]}`}
              className={({ isActive }) => `rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-secondary ${isActive && !l.to.includes("#") ? "text-primary" : "text-foreground/80"}`}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden md:block"><AccountButtons /></div>
        <button className="md:hidden" aria-label="Open menu" data-testid="nav-mobile-toggle" onClick={() => setOpen(!open)}>
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-border bg-white px-5 pb-5 md:hidden" data-testid="nav-mobile-menu">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block border-b border-border py-3 text-base font-medium">{l.label}</Link>
          ))}
          <div className="pt-4"><AccountButtons onDone={() => setOpen(false)} /></div>
        </div>
      )}
    </header>
  );
};
