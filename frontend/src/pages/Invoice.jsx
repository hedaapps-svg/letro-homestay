import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { Printer, Download, Pencil } from "lucide-react";
import { api, imgUrl, inr, fmtDate, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Seo } from "@/components/site/Seo";
import { InvoiceEditor } from "@/components/admin/InvoiceEditor";
import { Button } from "@/components/ui/button";

const Line = ({ desc, sub, qty, rate, amount }) => (
  <tr className="border-b border-border">
    <td className="py-2.5 pr-3"><p>{desc}</p>{sub && <p className="text-xs text-muted-foreground">{sub}</p>}</td>
    <td className="py-2.5 text-right tabular-nums">{qty}</td>
    <td className="py-2.5 text-right tabular-nums">{inr(rate)}</td>
    <td className="py-2.5 text-right tabular-nums">{inr(amount)}</td>
  </tr>
);

const Total = ({ label, value, strong, id }) => (
  <div className={`flex justify-between py-1.5 ${strong ? "border-t border-border pt-3 text-base font-semibold" : "text-sm"}`}>
    <span>{label}</span><span className="tabular-nums" data-testid={id}>{value}</span>
  </div>
);

const ItemLines = ({ inv }) => {
  const b = inv.booking;
  const main = b.type === "room"
    ? (b.price_lines?.length ? b.price_lines.map((l, i) => <Line key={`r${i}`} desc={b.item_name} sub={`${l.label} (per night)`} qty={l.nights} rate={l.rate} amount={l.rate * l.nights} />)
      : <Line desc={b.item_name} sub="Room charges (per night)" qty={b.nights} rate={b.unit_price} amount={b.amount} />)
    : <Line desc={b.item_name} sub="Tour / trek (per person)" qty={b.guests} rate={b.unit_price} amount={b.amount} />;
  return (
    <tbody>
      {main}
      {inv.food_orders.flatMap((o) => o.items.map((it, i) => (
        <Line key={`${o.id}-${i}`} desc={it.name} sub={`${o.meal_type} · ${fmtDate(o.meal_date)} ${o.meal_time}`} qty={it.qty} rate={it.price} amount={it.price * it.qty} />
      )))}
      {inv.extra_items.map((x, i) => <Line key={`x${i}`} desc={x.description} sub="Additional charge" qty={x.qty} rate={x.rate} amount={x.qty * x.rate} />)}
    </tbody>
  );
};

export const InvoiceDocument = ({ inv, docRef }) => {
  const { booking: b, settings: s, bill_to: to } = inv;
  return (
    <div ref={docRef} className="relative rounded-lg border border-border bg-white p-8 print:border-0 sm:p-10" data-testid="invoice-document">
      <div className="flex flex-wrap items-start justify-between gap-6 border-b border-border pb-6">
        <div className="flex items-start gap-4">
          {s.logo ? <img src={imgUrl(s.logo)} crossOrigin="anonymous" alt="logo" className="h-16 w-16 rounded-md object-contain" data-testid="invoice-logo" /> : <span className="grid h-16 w-16 place-items-center rounded-md bg-primary font-display text-2xl text-white">L</span>}
          <div>
            <p className="font-display text-2xl font-semibold" data-testid="invoice-homestay-name">{s.name}</p>
            <p className="max-w-xs text-sm text-muted-foreground" data-testid="invoice-address">{s.address}</p>
            <p className="text-sm text-muted-foreground">{s.phone} · {s.email}</p>
            {s.gstin && <p className="text-sm text-muted-foreground">GSTIN: {s.gstin}</p>}
          </div>
        </div>
        <div className="text-right text-sm">
          <p className="text-lg font-semibold">INVOICE</p>
          <p className="tabular-nums" data-testid="invoice-number">No. {inv.invoice_no}</p>
          <p className="tabular-nums" data-testid="invoice-date">Date: {fmtDate(inv.invoice_date)}</p>
          <p className="tabular-nums text-muted-foreground">Booking {b.booking_no}</p>
        </div>
      </div>
      <div className="grid gap-4 py-6 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Billed to</p>
          <p className="font-medium" data-testid="invoice-guest-name">{to.name}</p>
          <p>{to.phone}</p><p>{to.email}</p>
          {to.address && <p className="whitespace-pre-line" data-testid="invoice-bill-address">{to.address}</p>}
          {to.gstin && <p>GSTIN: {to.gstin}</p>}
        </div>
        <div className="sm:text-right"><p className="text-xs text-muted-foreground">{b.type === "room" ? "Stay" : "Tour date"}</p>
          <p className="font-medium tabular-nums">{b.type === "room" ? `${fmtDate(b.check_in)} → ${fmtDate(b.check_out)}` : fmtDate(b.tour_date)}</p>
          <p>{b.guests} guest(s)</p></div>
      </div>
      <table className="w-full text-sm" data-testid="invoice-lines">
        <thead><tr className="border-b-2 border-foreground/80 text-left text-xs text-muted-foreground"><th className="py-2">Description</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Rate</th><th className="py-2 text-right">Amount</th></tr></thead>
        <ItemLines inv={inv} />
      </table>
      <div className="ml-auto mt-6 max-w-xs">
        {inv.food_total > 0 && <Total label="Food & beverages" value={inr(inv.food_total)} />}
        {inv.extras_total > 0 && <Total label="Additional charges" value={inr(inv.extras_total)} />}
        {inv.discount > 0 && <Total label="Discount" value={`− ${inr(inv.discount)}`} id="invoice-discount" />}
        <Total label="Subtotal" value={inr(inv.subtotal)} id="invoice-subtotal" />
        {inv.tax_percent > 0 && <Total label={`GST (${inv.tax_percent}%)`} value={inr(inv.tax)} />}
        <Total label="Total" value={inr(inv.grand_total)} strong id="invoice-total" />
        <Total label="Paid" value={inr(inv.paid)} id="invoice-paid" />
        <Total label="Balance due" value={inr(inv.balance)} strong id="invoice-balance" />
      </div>
      {inv.balance === 0 && <div className="absolute right-10 top-36 rotate-[-12deg] rounded-md border-2 border-primary px-4 py-1 text-lg font-bold tracking-widest text-primary opacity-80" data-testid="invoice-paid-stamp">PAID</div>}
      {b.payment?.reference && <p className="mt-6 text-xs text-muted-foreground">Payment ref: {b.payment.reference} ({b.payment.method})</p>}
      {inv.notes && <p className="mt-3 whitespace-pre-line text-sm" data-testid="invoice-notes">{inv.notes}</p>}
      <p className="mt-8 border-t border-border pt-4 text-center text-sm text-muted-foreground">{s.invoice_footer}</p>
    </div>
  );
};

export const downloadPdf = async (el, name) => {
  const html2pdf = (await import("html2pdf.js")).default;
  await html2pdf().set({ margin: 8, filename: `${name}.pdf`, image: { type: "jpeg", quality: 0.95 }, html2canvas: { scale: 2, useCORS: true }, jsPDF: { unit: "mm", format: "a4" } }).from(el).save();
};

export default function Invoice() {
  const { id } = useParams();
  const { user } = useApp();
  const [inv, setInv] = useState(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const load = useCallback(() => api.get(`/bookings/${id}/invoice`).then((r) => setInv(r.data)).catch((e) => toast.error(errMsg(e))), [id]);
  useEffect(() => {
    load();
  }, [load]);
  if (!inv) return <div className="h-screen" />;

  const download = async () => {
    setBusy(true);
    try {
      await downloadPdf(ref.current, `Invoice-${inv.invoice_no}`);
    } catch (e) {
      toast.error("Could not create the PDF. Use Print and choose Save as PDF.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 print:max-w-none print:p-0" data-testid="invoice-page">
      <Seo title={`Invoice ${inv.invoice_no}`} />
      <div className="mb-6 flex flex-wrap justify-end gap-2 print:hidden">
        {user?.role === "admin" && <Button variant="outline" onClick={() => setEditing(true)} data-testid="invoice-edit-btn"><Pencil className="mr-1.5 h-4 w-4" />Edit invoice</Button>}
        <Button variant="outline" onClick={() => window.print()} data-testid="invoice-print-btn"><Printer className="mr-1.5 h-4 w-4" />Print</Button>
        <Button onClick={download} disabled={busy} data-testid="invoice-download-btn"><Download className="mr-1.5 h-4 w-4" />{busy ? "Preparing..." : "Download PDF"}</Button>
      </div>
      <InvoiceDocument inv={inv} docRef={ref} />
      {editing && <InvoiceEditor inv={inv} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />}
    </div>
  );
}
