import { Link, Outlet } from "react-router-dom";
import { MapPin, Phone, Mail } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { Navbar, Brand } from "@/components/site/Navbar";

const Footer = () => {
  const { settings: s } = useApp();
  if (!s) return null;
  return (
    <footer className="mt-24 bg-primary text-white print:hidden" data-testid="site-footer">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 md:grid-cols-3 lg:px-8">
        <div className="space-y-4">
          <Brand light />
          <p className="max-w-xs text-sm text-white/75">{s.tagline}</p>
          {s.footer_text && <p className="max-w-xs whitespace-pre-line text-sm text-white/65" data-testid="footer-text">{s.footer_text}</p>}
        </div>
        <div className="space-y-3 text-sm text-white/85">
          <p className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /><a href={s.map_link} target="_blank" rel="noreferrer" className="hover:underline">{s.address}</a></p>
          <p className="flex gap-2"><Phone className="h-4 w-4" /><a href={`tel:${s.phone}`}>{s.phone}</a></p>
          <p className="flex gap-2"><Mail className="h-4 w-4" /><a href={`mailto:${s.email}`}>{s.email}</a></p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm text-white/85">
          <Link to="/rooms" className="hover:underline">Rooms</Link>
          <Link to="/tours" className="hover:underline">Treks & Tours</Link>
          <Link to="/menu" className="hover:underline">Farm Food</Link>
          <Link to="/account" className="hover:underline">My bookings</Link>
          <Link to="/login" className="hover:underline">Sign in</Link>
          <Link to="/register" className="hover:underline">Create account</Link>
          <Link to="/terms" className="hover:underline" data-testid="footer-terms-link">Terms & house rules</Link>
        </div>
      </div>
      <div className="border-t border-white/15 py-5 text-center text-xs text-white/60">© {new Date().getFullYear()} {s.name}. All rights reserved.</div>
    </footer>
  );
};

export default function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
