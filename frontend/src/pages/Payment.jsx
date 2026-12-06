import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Copy, Smartphone, Upload } from "lucide-react";
import { api, imgUrl, inr, fmtDate, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Seo } from "@/components/site/Seo";
import { StatusPill } from "@/components/site/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const CopyRow = ({ label, value, id }) => (
  <div className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-0">
    <div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="truncate font-medium tabular-nums" data-testid={`pay-${id}`}>{value}</p></div>
    <button type="button" aria-label={`Copy ${label}`} data-testid={`copy-${id}-btn`} onClick={() => { navigator.clipboard?.writeText(String(value)); toast.success(`${label} copied`); }} className="rounded-md p-2 hover:bg-secondary"><Copy className="h-4 w-4" /></button>
  </div>
);

const UploadForm = ({ booking, onDone }) => {
  const [ref, setRef] = useState("");
  const [method, setMethod] = useState("UPI");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!file) return toast.error("Please attach the payment screenshot");
    const fd = new FormData();
    fd.append("reference", ref);
    fd.append("method", method);
    fd.append("screenshot", file);
    setBusy(true);
    try {
      await api.post(`/bookings/${booking.id}/payment`, fd);
      toast.success("Payment sent for verification. We will confirm soon.");
      onDone();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border border-border bg-white p-5" data-testid="payment-upload-form">
      <h2 className="text-lg font-semibold">After paying, send us the proof</h2>
      <div className="flex gap-2">
        {["UPI", "Bank transfer"].map((m) => (
          <button type="button" key={m} onClick={() => setMethod(m)} data-testid={`pay-method-${m.split(" ")[0].toLowerCase()}`}
            className={`rounded-full border px-3 py-1 text-sm ${method === m ? "border-primary bg-[#e8f2ed] text-primary" : "border-border"}`}>{m}</button>
        ))}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ref">Transaction / UTR reference number</Label>
        <Input id="ref" required minLength={4} value={ref} onChange={(e) => setRef(e.target.value)} data-testid="payment-reference-input" />
      </div>
      <label htmlFor="shot" className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border p-6 text-center text-sm hover:bg-secondary">
        <Upload className="h-5 w-5 text-primary" />
        <span>{file ? file.name : "Tap to attach payment screenshot (JPG/PNG, under 8 MB)"}</span>
        <input id="shot" type="file" accept="image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} data-testid="payment-screenshot-input" />
      </label>
      <Button type="submit" className="h-11 w-full" disabled={busy} data-testid="payment-submit-btn">{busy ? "Uploading..." : "Submit payment proof"}</Button>
    </form>
  );
};

export default function Payment() {
  const { id } = useParams();
  const { settings: s } = useApp();
  const navigate = useNavigate();
  const [b, setB] = useState(null);

  useEffect(() => {
    api.get(`/bookings/${id}`).then((r) => setB(r.data)).catch((e) => toast.error(errMsg(e)));
  }, [id]);

  if (!b || !s) return <div className="h-screen" />;
  const canPay = ["pending_payment", "rejected"].includes(b.status);
  const payAmount = b.pay_amount ?? b.amount;
  const upiLink = `upi://pay?pa=${encodeURIComponent(s.upi_id)}&pn=${encodeURIComponent(s.name)}&am=${payAmount}&cu=INR&tn=${b.booking_no}`;

  return (
    <div className="mx-auto max-w-5xl px-5 py-12 lg:px-8" data-testid="payment-page">
      <Seo title="Complete payment" />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-4xl font-semibold tracking-tight">Complete your payment</h1>
        <StatusPill status={b.status} testId="payment-booking-status" />
      </div>
      <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2 rounded-lg border border-border bg-white p-5 text-sm">
        <div><p className="text-xs text-muted-foreground">Booking</p><p className="font-medium tabular-nums" data-testid="payment-booking-no">{b.booking_no}</p></div>
        <div><p className="text-xs text-muted-foreground">For</p><p className="font-medium">{b.item_name}</p></div>
        <div><p className="text-xs text-muted-foreground">Dates</p><p className="font-medium tabular-nums">{b.type === "room" ? `${fmtDate(b.check_in)} → ${fmtDate(b.check_out)}` : fmtDate(b.tour_date)}</p></div>
        <div><p className="text-xs text-muted-foreground">Amount to pay</p><p className="text-xl font-semibold tabular-nums text-primary" data-testid="payment-amount">{inr(payAmount)}</p>{b.tax_percent > 0 && <p className="text-xs text-muted-foreground">incl. {b.tax_percent}% GST</p>}</div>
      </div>
      {b.status === "rejected" && b.admin_note && <p className="mt-4 rounded-md bg-[#f9dedc] p-3 text-sm text-[#410e0b]" data-testid="payment-rejected-note">Host note: {b.admin_note}</p>}
      {!canPay ? (
        <div className="mt-8 rounded-lg border border-border bg-white p-6">
          <p>{b.status === "payment_submitted" ? "Thanks! Your payment proof is with us. We will confirm your booking after checking it." : "No payment needed for this booking right now."}</p>
          <Button className="mt-4" onClick={() => navigate("/account")} data-testid="payment-goto-account-btn">Go to my bookings</Button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground">{s.payment_note}</p>
            <div className="rounded-lg border border-border bg-white p-5 text-center" data-testid="upi-qr-box">
              <p className="mb-3 text-sm font-medium">Scan to pay with any UPI app</p>
              {s.upi_qr ? <img src={imgUrl(s.upi_qr)} alt="UPI QR code" className="mx-auto h-56 w-56 object-contain" data-testid="upi-qr-image" /> : <p className="text-sm text-muted-foreground">QR code will appear here once added by the host.</p>}
              <Button asChild variant="outline" className="mt-4 md:hidden" data-testid="open-upi-app-btn"><a href={upiLink}><Smartphone className="mr-1.5 h-4 w-4" />Open UPI app</a></Button>
              <div className="mt-3 text-left"><CopyRow label="UPI ID" value={s.upi_id} id="upi-id" /></div>
            </div>
            <div className="rounded-lg border border-border bg-white px-5 py-2" data-testid="bank-details-box">
              <CopyRow label="Account name" value={s.bank_account_name} id="acc-name" />
              <CopyRow label="Account number" value={s.bank_account_number} id="acc-no" />
              <CopyRow label="IFSC" value={s.bank_ifsc} id="ifsc" />
              <CopyRow label="Bank" value={`${s.bank_name}, ${s.bank_branch}`} id="bank" />
              <CopyRow label="Amount" value={payAmount} id="amount" />
            </div>
          </div>
          <UploadForm booking={b} onDone={() => navigate("/account")} />
        </div>
      )}
    </div>
  );
}
