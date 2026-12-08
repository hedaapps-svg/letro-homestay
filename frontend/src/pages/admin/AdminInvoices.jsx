import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, FileText } from "lucide-react";
import { api, inr, fmtDate } from "@/lib/api";
import { PageHeader } from "@/components/admin/AdminLayout";
import { StatusPill } from "@/components/site/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function AdminInvoices() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => {
      api.get("/admin/bookings", { params: { status: "all", q: q || undefined } }).then((r) => setRows(r.data.filter((b) => b.status !== "cancelled")));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div data-testid="admin-invoices-page">
      <PageHeader title="Invoices" sub="Open any booking's invoice to check it, edit it or download it as PDF." />
      <div className="relative mb-4 w-full max-w-xs"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Name, booking no, phone" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" data-testid="invoices-search-input" /></div>
      <div className="overflow-x-auto rounded-lg border border-border bg-white">
        <table className="w-full min-w-[720px] text-sm" data-testid="invoices-table">
          <thead className="bg-secondary text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2.5">Invoice</th><th className="px-4">Guest</th><th className="px-4">For</th><th className="px-4">Dates</th><th className="px-4 text-right">Booking amount</th><th className="px-4">Status</th><th className="px-4" /></tr></thead>
          <tbody>
            {(rows || []).map((b) => (
              <tr key={b.id} className="border-t border-border" data-testid={`invoice-row-${b.booking_no}`}>
                <td className="px-4 py-3 tabular-nums">{b.invoice_edit?.invoice_no || b.booking_no}{b.invoice_edit && <span className="ml-1.5 rounded bg-secondary px-1.5 text-[10px]">edited</span>}</td>
                <td className="px-4">{b.invoice_edit?.bill_to_name || b.guest_name}</td>
                <td className="px-4">{b.item_name}</td>
                <td className="whitespace-nowrap px-4 tabular-nums">{b.type === "room" ? `${fmtDate(b.check_in)} → ${fmtDate(b.check_out)}` : fmtDate(b.tour_date)}</td>
                <td className="px-4 text-right tabular-nums">{inr(b.amount)}</td>
                <td className="px-4"><StatusPill status={b.status} /></td>
                <td className="px-4 text-right"><Button size="sm" variant="outline" asChild data-testid={`open-invoice-${b.booking_no}`}><Link to={`/admin/invoices/${b.id}`}><FileText className="mr-1 h-3.5 w-3.5" />Open</Link></Button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows && !rows.length && <p className="p-8 text-center text-muted-foreground">No invoices yet.</p>}
        {!rows && <p className="p-8 text-center text-muted-foreground">Loading...</p>}
      </div>
    </div>
  );
}
