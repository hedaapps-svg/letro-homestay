import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { api, errMsg, inr } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const F = ({ id, label, children }) => <div className="space-y-1"><Label htmlFor={id}>{label}</Label>{children}</div>;

export const InvoiceEditor = ({ inv, onClose, onSaved }) => {
  const e = inv.edit || {};
  const [f, setF] = useState({
    invoice_no: inv.invoice_no, invoice_date: inv.invoice_date,
    bill_to_name: inv.bill_to.name, bill_to_phone: inv.bill_to.phone, bill_to_email: inv.bill_to.email,
    bill_to_address: inv.bill_to.address, bill_to_gstin: inv.bill_to.gstin,
    extra_items: e.extra_items || [], discount: e.discount || "", tax_percent: inv.tax_percent,
    paid: e.paid ?? "", notes: e.notes || "",
  });
  const [busy, setBusy] = useState(false);
  const set = (k) => (ev) => setF({ ...f, [k]: ev.target.value });
  const setItem = (i, k, v) => setF({ ...f, extra_items: f.extra_items.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });

  const save = async () => {
    setBusy(true);
    try {
      await api.put(`/admin/bookings/${inv.booking.id}/invoice`, {
        ...f,
        extra_items: f.extra_items.filter((x) => x.description).map((x) => ({ description: x.description, qty: Number(x.qty || 1), rate: Number(x.rate || 0) })),
        discount: Number(f.discount || 0), tax_percent: f.tax_percent === "" ? null : Number(f.tax_percent),
        paid: f.paid === "" ? null : Number(f.paid),
      });
      toast.success("Invoice saved");
      onSaved();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    try {
      await api.delete(`/admin/bookings/${inv.booking.id}/invoice`);
      toast.success("Invoice reset to original");
      onSaved();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto" data-testid="invoice-editor">
        <DialogHeader><DialogTitle>Edit invoice</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <F id="ie-no" label="Invoice number"><Input id="ie-no" value={f.invoice_no} onChange={set("invoice_no")} data-testid="ie-invoice-no" /></F>
          <F id="ie-date" label="Invoice date"><Input id="ie-date" type="date" value={f.invoice_date} onChange={set("invoice_date")} data-testid="ie-invoice-date" /></F>
          <F id="ie-name" label="Bill to name"><Input id="ie-name" value={f.bill_to_name} onChange={set("bill_to_name")} data-testid="ie-bill-name" /></F>
          <F id="ie-phone" label="Phone"><Input id="ie-phone" value={f.bill_to_phone} onChange={set("bill_to_phone")} data-testid="ie-bill-phone" /></F>
          <F id="ie-email" label="Email"><Input id="ie-email" value={f.bill_to_email} onChange={set("bill_to_email")} data-testid="ie-bill-email" /></F>
          <F id="ie-gst" label="Guest GSTIN (optional)"><Input id="ie-gst" value={f.bill_to_gstin} onChange={set("bill_to_gstin")} data-testid="ie-bill-gstin" /></F>
          <div className="sm:col-span-2"><F id="ie-addr" label="Billing address (optional)"><Textarea id="ie-addr" rows={2} value={f.bill_to_address} onChange={set("bill_to_address")} data-testid="ie-bill-address" /></F></div>
        </div>
        <div className="space-y-2">
          <Label>Additional charges (e.g. bonfire, transport, extra bed)</Label>
          {f.extra_items.map((x, i) => (
            <div key={i} className="grid grid-cols-[1fr_70px_100px_auto] gap-2" data-testid={`ie-item-${i}`}>
              <Input placeholder="Description" value={x.description} onChange={(ev) => setItem(i, "description", ev.target.value)} data-testid={`ie-item-desc-${i}`} />
              <Input type="number" min="1" placeholder="Qty" value={x.qty} onChange={(ev) => setItem(i, "qty", ev.target.value)} data-testid={`ie-item-qty-${i}`} />
              <Input type="number" min="0" placeholder="Rate" value={x.rate} onChange={(ev) => setItem(i, "rate", ev.target.value)} data-testid={`ie-item-rate-${i}`} />
              <Button variant="ghost" size="icon" aria-label="Remove line" onClick={() => setF({ ...f, extra_items: f.extra_items.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => setF({ ...f, extra_items: [...f.extra_items, { description: "", qty: 1, rate: "" }] })} data-testid="ie-add-item-btn"><Plus className="mr-1 h-4 w-4" />Add line</Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <F id="ie-disc" label="Discount (₹)"><Input id="ie-disc" type="number" min="0" value={f.discount} onChange={set("discount")} data-testid="ie-discount" /></F>
          <F id="ie-tax" label="GST %"><Input id="ie-tax" type="number" min="0" max="100" value={f.tax_percent} onChange={set("tax_percent")} data-testid="ie-tax" /></F>
          <F id="ie-paid" label="Amount paid (₹)"><Input id="ie-paid" type="number" min="0" placeholder={`Auto: ${inr(inv.paid)}`} value={f.paid} onChange={set("paid")} data-testid="ie-paid" /></F>
        </div>
        <F id="ie-notes" label="Note on invoice"><Textarea id="ie-notes" rows={2} value={f.notes} onChange={set("notes")} data-testid="ie-notes" /></F>
        <DialogFooter className="gap-2">
          {inv.edit && Object.keys(inv.edit).length > 0 && <Button variant="ghost" onClick={reset} data-testid="ie-reset-btn">Reset to original</Button>}
          <Button onClick={save} disabled={busy} data-testid="ie-save-btn">{busy ? "Saving..." : "Save invoice"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
