import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { api, inr, fmtDate, errMsg, privateImgUrl } from "@/lib/api";
import { PageHeader } from "@/components/admin/AdminLayout";
import { StatusPill } from "@/components/site/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const FILTERS = [["payment_submitted", "To verify"], ["confirmed", "Confirmed"], ["pending_payment", "Awaiting payment"], ["checked_out", "Checked out"], ["rejected", "Rejected"], ["cancelled", "Cancelled"], ["all", "All"]];

const Stats = ({ s }) => (
  <div className="mb-6 grid grid-cols-2 divide-x divide-y divide-border overflow-hidden rounded-lg border border-border bg-white sm:grid-cols-5 sm:divide-y-0" data-testid="admin-stats">
    {[["Payments to verify", s.pending_payments, "stat-pending"], ["Check-ins today", s.checkins_today, "stat-checkins"], ["Meals to cook today", s.food_today, "stat-food"], ["Active rooms", s.active_rooms, "stat-rooms"], ["This month income", inr(s.month_revenue), "stat-month"]].map(([l, v, id]) => (
      <div key={id} className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="mt-1 text-2xl font-semibold tabular-nums" data-testid={id}>{v ?? 0}</p></div>
    ))}
  </div>
);

const BookingDialog = ({ b, onClose, onSaved }) => {
  const [note, setNote] = useState(b.admin_note || "");
  const [busy, setBusy] = useState(false);
  const act = async (status, settled) => {
    setBusy(true);
    try {
      await api.post(`/admin/bookings/${b.id}/status`, { status, admin_note: note, ...(settled !== undefined ? { settled } : {}) });
      toast.success("Booking updated");
      onSaved();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto" data-testid="booking-detail-dialog">
        <DialogHeader><DialogTitle className="flex items-center gap-3">{b.booking_no} <StatusPill status={b.status} /></DialogTitle></DialogHeader>
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2 text-sm">
            <p className="text-base font-semibold">{b.item_name}</p>
            <p className="tabular-nums">{b.type === "room" ? `${fmtDate(b.check_in)} → ${fmtDate(b.check_out)} · ${b.nights} night(s)` : `Tour on ${fmtDate(b.tour_date)}`}</p>
            <p>{b.guests} guest(s) · <span className="font-semibold tabular-nums">{inr(b.amount)}</span></p>
            <div className="border-t border-border pt-2"><p className="font-medium">{b.guest_name}</p><p>{b.guest_phone}</p><p>{b.guest_email}</p></div>
            {b.notes && <p className="text-muted-foreground">Guest note: {b.notes}</p>}
            {b.payment && <div className="border-t border-border pt-2"><p className="text-xs text-muted-foreground">Payment ({b.payment.method})</p><p className="font-medium tabular-nums" data-testid="booking-payment-ref">Ref: {b.payment.reference}</p><p className="text-xs text-muted-foreground">Sent {new Date(b.payment.submitted_at).toLocaleString("en-IN")}</p></div>}
          </div>
          <div>
            {b.payment?.screenshot ? (
              <a href={privateImgUrl(b.payment.screenshot)} target="_blank" rel="noreferrer"><img src={privateImgUrl(b.payment.screenshot)} alt="Payment screenshot" className="max-h-80 w-full rounded-md border border-border object-contain" data-testid="booking-payment-screenshot" /></a>
            ) : <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No payment proof yet</p>}
          </div>
        </div>
        <div className="space-y-1.5"><Label htmlFor="anote">Note to guest (shown in their account)</Label><Textarea id="anote" rows={2} value={note} onChange={(e) => setNote(e.target.value)} data-testid="booking-admin-note" /></div>
        <div className="flex flex-wrap gap-2">
          {["payment_submitted", "pending_payment", "rejected"].includes(b.status) && <Button disabled={busy} onClick={() => act("confirmed")} data-testid="approve-booking-btn">Approve booking</Button>}
          {b.status === "payment_submitted" && <Button variant="outline" disabled={busy} onClick={() => act("rejected")} data-testid="reject-booking-btn">Reject payment</Button>}
          {b.status === "confirmed" && <Button variant="outline" disabled={busy} onClick={() => act("checked_out", true)} data-testid="checkout-booking-btn">Check out & mark bill paid</Button>}
          {!["cancelled", "checked_out"].includes(b.status) && <Button variant="ghost" disabled={busy} onClick={() => act("cancelled")} data-testid="cancel-booking-admin-btn">Cancel booking</Button>}
          <Button variant="ghost" asChild data-testid="booking-invoice-link"><Link to={`/invoice/${b.id}`} target="_blank">Invoice</Link></Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default function AdminBookings() {
  const [stats, setStats] = useState({});
  const [status, setStatus] = useState("payment_submitted");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(null);

  const load = () => {
    api.get("/admin/stats").then((r) => setStats(r.data));
    api.get("/admin/bookings", { params: { status, q: q || undefined } }).then((r) => setRows(r.data));
  };
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, q]);

  return (
    <div data-testid="admin-bookings-page">
      <PageHeader title="Bookings" sub="Check payment proofs and approve bookings." />
      <Stats s={stats} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Name, booking no, phone, ref" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" data-testid="bookings-search-input" /></div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map(([v, l]) => <button key={v} onClick={() => setStatus(v)} data-testid={`bookings-filter-${v}`} className={`rounded-full border px-3 py-1 text-sm ${status === v ? "border-primary bg-[#e8f2ed] text-primary" : "border-border bg-white"}`}>{l}</button>)}
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-white">
        <table className="w-full min-w-[760px] text-sm" data-testid="bookings-table">
          <thead className="bg-secondary text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2.5">Booking</th><th className="px-4">Guest</th><th className="px-4">For</th><th className="px-4">Dates</th><th className="px-4 text-right">Amount</th><th className="px-4">Status</th></tr></thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id} onClick={() => setOpen(b)} className="cursor-pointer border-t border-border hover:bg-secondary/50" data-testid={`booking-row-${b.booking_no}`}>
                <td className="px-4 py-3 tabular-nums">{b.booking_no}</td>
                <td className="px-4"><p className="font-medium">{b.guest_name}</p><p className="text-xs text-muted-foreground">{b.guest_phone}</p></td>
                <td className="px-4">{b.item_name}</td>
                <td className="whitespace-nowrap px-4 tabular-nums">{b.type === "room" ? `${fmtDate(b.check_in)} → ${fmtDate(b.check_out)}` : fmtDate(b.tour_date)}</td>
                <td className="px-4 text-right font-medium tabular-nums">{inr(b.amount)}</td>
                <td className="px-4"><StatusPill status={b.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="p-8 text-center text-muted-foreground" data-testid="bookings-empty">No bookings here.</p>}
      </div>
      {open && <BookingDialog b={open} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); load(); }} />}
    </div>
  );
}
