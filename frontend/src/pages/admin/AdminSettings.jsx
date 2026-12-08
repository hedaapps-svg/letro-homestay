import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errMsg, fmtDate, API, TOKEN_KEY } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/admin/AdminLayout";
import { FieldsForm } from "@/components/admin/FieldsForm";
import { PasswordForm } from "@/pages/Account";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const GROUPS = {
  content: { label: "Homepage & page content", fields: [
    { name: "hero_image", label: "Homepage main photo", type: "image" }, { name: "tagline", label: "Homepage headline text under the name" },
    { name: "about_title", label: "About section title", full: true }, { name: "about", label: "About section text", type: "textarea", rows: 4 },
    { name: "about_image_1", label: "About photo 1", type: "image" }, { name: "about_image_2", label: "About photo 2", type: "image" },
    { name: "rooms_title", label: "Rooms section title" }, { name: "rooms_sub", label: "Rooms section subtitle" },
    { name: "tours_title", label: "Treks section title" }, { name: "tours_sub", label: "Treks section subtitle" },
    { name: "food_title", label: "Food section title", full: true }, { name: "food_text", label: "Food section text", type: "textarea" },
    { name: "food_image", label: "Food section photo", type: "image" }, { name: "steps_title", label: "'How booking works' title" },
    { name: "step1_title", label: "Step 1 title" }, { name: "step1_text", label: "Step 1 text" },
    { name: "step2_title", label: "Step 2 title" }, { name: "step2_text", label: "Step 2 text" },
    { name: "step3_title", label: "Step 3 title" }, { name: "step3_text", label: "Step 3 text" },
    { name: "location_title", label: "Location section title" }, { name: "menu_title", label: "Food menu page title" },
    { name: "menu_intro", label: "Food menu page intro", type: "textarea", rows: 2 }, { name: "auth_image", label: "Sign-in / register page photo", type: "image" },
    { name: "footer_text", label: "Footer text (optional, under tagline)", type: "textarea", rows: 2 },
  ] },
  details: { label: "Homestay details", fields: [
    { name: "name", label: "Homestay name" },
    { name: "logo", label: "Logo (used on site and invoices)", type: "image" },
    { name: "address", label: "Full address", full: true },
    { name: "phone", label: "Phone" }, { name: "whatsapp", label: "WhatsApp number" }, { name: "email", label: "Email" }, { name: "gstin", label: "GSTIN (optional, shown on invoice)" },
    { name: "map_link", label: "Google Maps link", full: true }, { name: "map_embed", label: "Google Maps embed URL", full: true, hint: "Google Maps → Share → Embed a map → copy only the src link" },
    { name: "check_in_time", label: "Check-in time" }, { name: "check_out_time", label: "Check-out time" },
    { name: "tax_percent", label: "GST / tax % on invoice (0 for none)", type: "number" }, { name: "invoice_footer", label: "Invoice footer message" },
  ] },
  payment: { label: "Payment (Bank & UPI)", fields: [
    { name: "upi_id", label: "UPI ID" }, { name: "upi_qr", label: "UPI QR code image", type: "image" },
    { name: "bank_account_name", label: "Account holder name" }, { name: "bank_account_number", label: "Account number" },
    { name: "bank_ifsc", label: "IFSC" }, { name: "bank_name", label: "Bank name" }, { name: "bank_branch", label: "Branch" },
    { name: "payment_note", label: "Payment instructions shown to guests", type: "textarea" },
  ] },
  terms: { label: "Terms & rules", fields: [
    { name: "booking_terms", label: "Booking terms & conditions (cancellation, refund, ID, payment)", type: "textarea", rows: 8 },
    { name: "house_rules", label: "House rules", type: "textarea", rows: 8 },
  ] },
  meals: { label: "Meal times", fields: [
    { name: "breakfast_slots", label: "Breakfast times (comma separated, 24h)", type: "csv", full: true },
    { name: "lunch_slots", label: "Lunch times", type: "csv", full: true }, { name: "dinner_slots", label: "Dinner times", type: "csv", full: true },
  ] },
  alerts: { label: "Booking alerts", fields: [
    { name: "alert_emails", label: "Alert email(s), comma separated", full: true },
    { name: "alert_email_enabled", label: "Send email alerts", type: "switch" },
    { name: "alert_whatsapp", label: "WhatsApp number with country code (e.g. +919876543210)" },
    { name: "alert_whatsapp_enabled", label: "Send WhatsApp alerts", type: "switch" },
  ] },
  seo: { label: "SEO", fields: [
    { name: "seo_title", label: "Homepage title (50-60 characters)", full: true }, { name: "seo_description", label: "Meta description (150-160 characters)", type: "textarea" },
    { name: "seo_keywords", label: "Keywords (comma separated)", full: true }, { name: "og_image", label: "Social share image", type: "image" },
    { name: "site_url", label: "Website address", hint: "Used for canonical links and sitemap" }, { name: "google_site_verification", label: "Google Search Console verification code" },
    { name: "latitude", label: "Latitude (for Google)" }, { name: "longitude", label: "Longitude (for Google)" },
  ] },
};

const AlertsPanel = () => {
  const [info, setInfo] = useState({ logs: [], whatsapp_ready: false });
  const [busy, setBusy] = useState(false);
  const load = () => api.get("/admin/alerts").then((r) => setInfo(r.data));
  useEffect(() => {
    load();
  }, []);
  const test = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/admin/alerts/test");
      data.results.forEach((r) => (r.ok ? toast.success(`Test ${r.channel} sent`) : toast.error(`${r.channel}: ${r.error}`)));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
      load();
    }
  };
  return (
    <div className="mt-6 space-y-3 border-t border-border pt-4" data-testid="alerts-panel">
      <p className="text-sm">You get an alert each time a guest uploads payment proof.</p>
      <p className="text-sm text-muted-foreground" data-testid="whatsapp-status">WhatsApp: {info.whatsapp_ready ? "Twilio connected" : "Twilio keys not added yet (email still works)"}</p>
      <Button variant="outline" onClick={test} disabled={busy} data-testid="send-test-alert-btn">{busy ? "Sending..." : "Send test alert"}</Button>
      <p className="text-xs text-muted-foreground">Save settings first, then send a test.</p>
      <ul className="divide-y divide-border text-sm">
        {info.logs.map((l) => (
          <li key={l.id} className="flex flex-wrap gap-x-3 py-2" data-testid={`alert-log-${l.id}`}>
            <span className={l.ok ? "text-primary" : "text-destructive"}>{l.ok ? "Sent" : "Failed"}</span>
            <span className="capitalize">{l.channel}</span><span className="text-muted-foreground">{l.booking_no}</span>
            <span className="text-muted-foreground">{new Date(l.created_at).toLocaleString("en-IN")}</span>
            {!l.ok && <span className="w-full text-xs text-muted-foreground">{l.detail}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default function AdminSettings() {
  const { refreshSettings } = useApp();
  const [v, setV] = useState(null);
  const [initial, setInitial] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get("/settings").then((r) => {
      setV(r.data);
      setInitial(r.data);
    });
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const changed = Object.fromEntries(Object.entries(v).filter(([k, val]) => JSON.stringify(val) !== JSON.stringify(initial[k])));
      const { data } = await api.put("/admin/settings", changed);
      setV(data);
      setInitial(data);
      await refreshSettings();
      toast.success("Settings saved");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (!v) return null;
  return (
    <div data-testid="admin-settings-page">
      <PageHeader title="Settings" sub="Page content and photos, homestay details, payment info, alerts, meal times and SEO." action={<Button onClick={save} disabled={busy} data-testid="save-settings-btn">{busy ? "Saving..." : "Save settings"}</Button>} />
      <Tabs defaultValue="content">
        <TabsList className="flex h-auto flex-wrap justify-start">
          {Object.entries(GROUPS).map(([k, g]) => <TabsTrigger key={k} value={k} data-testid={`settings-tab-${k}`}>{g.label}</TabsTrigger>)}
          <TabsTrigger value="account" data-testid="settings-tab-account">Admin password</TabsTrigger>
          <TabsTrigger value="backup" data-testid="settings-tab-backup">Download backup</TabsTrigger>
        </TabsList>
        {Object.entries(GROUPS).map(([k, g]) => (
          <TabsContent key={k} value={k} className="mt-6 max-w-3xl rounded-lg border border-border bg-white p-5">
            <FieldsForm fields={g.fields} value={v} onChange={setV} />
            {k === "seo" && <p className="mt-4 text-xs text-muted-foreground">Sitemap for Google: {(v.site_url || "").replace(/\/$/, "")}/api/sitemap.xml</p>}
            {k === "alerts" && <AlertsPanel />}
          </TabsContent>
        ))}
        <TabsContent value="account" className="mt-6 max-w-3xl rounded-lg border border-border bg-white p-5"><PasswordForm /></TabsContent>
        <TabsContent value="backup" className="mt-6 max-w-3xl space-y-3 rounded-lg border border-border bg-white p-5">
          <p className="text-sm text-muted-foreground">Download the website code and database backup (only works while signed in as admin).</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild data-testid="download-website-btn"><a href={`${API}/downloads/website?auth=${localStorage.getItem(TOKEN_KEY)}`}>Download website (zip)</a></Button>
            <Button variant="outline" asChild data-testid="download-database-btn"><a href={`${API}/downloads/database?auth=${localStorage.getItem(TOKEN_KEY)}`}>Download database (zip)</a></Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export function AdminGuests() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    api.get("/admin/guests").then((r) => setRows(r.data));
  }, []);
  return (
    <div data-testid="admin-guests-page">
      <PageHeader title="Guests" sub="Everyone who has created an account." />
      <div className="overflow-x-auto rounded-lg border border-border bg-white">
        <table className="w-full min-w-[600px] text-sm">
          <thead className="bg-secondary text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2.5">Name</th><th className="px-4">Username</th><th className="px-4">Phone</th><th className="px-4">Email</th><th className="px-4">Joined</th></tr></thead>
          <tbody>{rows.map((u) => <tr key={u.id} className="border-t border-border" data-testid={`guest-row-${u.username}`}><td className="px-4 py-3 font-medium">{u.name}</td><td className="px-4">{u.username}</td><td className="px-4 tabular-nums">{u.phone}</td><td className="px-4">{u.email}</td><td className="px-4 tabular-nums">{fmtDate(u.created_at)}</td></tr>)}</tbody>
        </table>
        {!rows.length && <p className="p-8 text-center text-muted-foreground">No guest accounts yet.</p>}
      </div>
    </div>
  );
}
