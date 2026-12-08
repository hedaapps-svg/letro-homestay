import { useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { Seo } from "@/components/site/Seo";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const TermsText = ({ s }) => (
  <div className="space-y-6">
    <section data-testid="terms-booking">
      <h2 className="text-lg font-semibold">Booking terms & conditions</h2>
      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground/85">{s.booking_terms}</p>
    </section>
    <section data-testid="terms-house-rules">
      <h2 className="text-lg font-semibold">House rules</h2>
      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground/85">{s.house_rules}</p>
    </section>
  </div>
);

export const TermsAgree = ({ checked, onChange }) => {
  const { settings: s } = useApp();
  const [open, setOpen] = useState(false);
  if (!s) return null;
  return (
    <div className="rounded-md bg-secondary p-3 text-sm" data-testid="terms-agree-box">
      <label className="flex items-start gap-2.5">
        <Checkbox checked={checked} onCheckedChange={(v) => onChange(!!v)} className="mt-0.5" data-testid="terms-agree-checkbox" />
        <span>I have read and agree to the{" "}
          <button type="button" onClick={() => setOpen(true)} className="font-medium text-primary underline underline-offset-2" data-testid="terms-open-btn">booking terms and house rules</button>
        </span>
      </label>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto" data-testid="terms-dialog">
          <DialogHeader><DialogTitle>Before you book</DialogTitle></DialogHeader>
          <TermsText s={s} />
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default function TermsPage() {
  const { settings: s } = useApp();
  if (!s) return <div className="h-screen" />;
  return (
    <div className="mx-auto max-w-3xl px-5 py-14" data-testid="terms-page">
      <Seo title="Booking Terms & House Rules" description={`Booking terms, cancellation policy and house rules for ${s.name}.`} />
      <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Terms & house rules</h1>
      <div className="mt-8"><TermsText s={s} /></div>
      <p className="mt-10 text-sm text-muted-foreground">Questions? Call <a href={`tel:${s.phone}`} className="text-primary">{s.phone}</a> or <Link to="/" className="text-primary">go back home</Link>.</p>
    </div>
  );
}
