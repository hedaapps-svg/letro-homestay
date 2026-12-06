import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errMsg, fmtDate } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/admin/AdminLayout";
import { FieldsForm } from "@/components/admin/FieldsForm";
import { PasswordForm } from "@/pages/Account";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const GROUPS = {
  details: { label: "Homestay details", fields: [
    { name: "name", label: "Homestay name" }, { name: "tagline", label: "Tagline" },
    { name: "logo", label: "Logo (used on site and invoices)", type: "image" }, { name: "hero_image", label: "Homepage main photo", type: "image" },
    { name: "about", label: "About text (homepage)", type: "textarea", rows: 4 }, { name: "address", label: "Full address", full: true },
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
  meals: { label: "Meal times", fields: [
    { name: "breakfast_slots", label: "Breakfast times (comma separated, 24h)", type: "csv", full: true },
    { name: "lunch_slots", label: "Lunch times", type: "csv", full: true }, { name: "dinner_slots", label: "Dinner times", type: "csv", full: true },
  ] },
  seo: { label: "SEO", fields: [
    { name: "seo_title", label: "Homepage title (50-60 characters)", full: true }, { name: "seo_description", label: "Meta description (150-160 characters)", type: "textarea" },
    { name: "seo_keywords", label: "Keywords (comma separated)", full: true }, { name: "og_image", label: "Social share image", type: "image" },
    { name: "site_url", label: "Website address", hint: "Used for canonical links and sitemap" }, { name: "google_site_verification", label: "Google Search Console verification code" },
    { name: "latitude", label: "Latitude (for Google)" }, { name: "longitude", label: "Longitude (for Google)" },
  ] },
};

export default function AdminSettings() {
  const { refreshSettings } = useApp();
  const [v, setV] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get("/settings").then((r) => setV(r.data));
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await api.put("/admin/settings", v);
      setV(data);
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
      <PageHeader title="Settings" sub="Homestay details, payment info, meal times and SEO." action={<Button onClick={save} disabled={busy} data-testid="save-settings-btn">{busy ? "Saving..." : "Save settings"}</Button>} />
      <Tabs defaultValue="details">
        <TabsList className="flex h-auto flex-wrap justify-start">
          {Object.entries(GROUPS).map(([k, g]) => <TabsTrigger key={k} value={k} data-testid={`settings-tab-${k}`}>{g.label}</TabsTrigger>)}
          <TabsTrigger value="account" data-testid="settings-tab-account">Admin password</TabsTrigger>
        </TabsList>
        {Object.entries(GROUPS).map(([k, g]) => (
          <TabsContent key={k} value={k} className="mt-6 max-w-3xl rounded-lg border border-border bg-white p-5">
            <FieldsForm fields={g.fields} value={v} onChange={setV} />
            {k === "seo" && <p className="mt-4 text-xs text-muted-foreground">Sitemap for Google: {(v.site_url || "").replace(/\/$/, "")}/api/sitemap.xml</p>}
          </TabsContent>
        ))}
        <TabsContent value="account" className="mt-6 max-w-3xl rounded-lg border border-border bg-white p-5"><PasswordForm /></TabsContent>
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
