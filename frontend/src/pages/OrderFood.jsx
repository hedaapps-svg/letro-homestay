import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Minus, Plus } from "lucide-react";
import { api, inr, fmtDate, errMsg, todayISO, addDays } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Seo } from "@/components/site/Seo";
import { groupMenu, VegMark } from "@/pages/Menu";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const MEALS = ["breakfast", "lunch", "dinner"];

const stayDates = (b) => {
  if (!b) return [];
  const out = [];
  for (let d = b.check_in; d <= b.check_out; d = addDays(d, 1)) if (d >= todayISO()) out.push(d);
  return out;
};

const Qty = ({ value, onChange, id }) => (
  <div className="flex items-center gap-2">
    <button type="button" aria-label="Less" data-testid={`qty-minus-${id}`} onClick={() => onChange(Math.max(0, value - 1))} className="grid h-8 w-8 place-items-center rounded-md border border-border hover:bg-secondary"><Minus className="h-3.5 w-3.5" /></button>
    <span className="w-6 text-center tabular-nums" data-testid={`qty-value-${id}`}>{value}</span>
    <button type="button" aria-label="More" data-testid={`qty-plus-${id}`} onClick={() => onChange(value + 1)} className="grid h-8 w-8 place-items-center rounded-md border border-border hover:bg-secondary"><Plus className="h-3.5 w-3.5" /></button>
  </div>
);

export default function OrderFood() {
  const { settings: s } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [bookings, setBookings] = useState(null);
  const [menu, setMenu] = useState([]);
  const [bookingId, setBookingId] = useState(params.get("booking") || "");
  const [meal, setMeal] = useState("lunch");
  const [mealDate, setMealDate] = useState("");
  const [time, setTime] = useState("");
  const [qty, setQty] = useState({});
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/bookings/mine").then((r) => {
      const ok = r.data.filter((b) => b.type === "room" && ["payment_submitted", "confirmed"].includes(b.status) && b.check_out >= todayISO());
      setBookings(ok);
      if (!params.get("booking") && ok[0]) setBookingId(ok[0].id);
    });
    api.get("/menu").then((r) => setMenu(r.data));
  }, [params]);

  const booking = bookings?.find((b) => b.id === bookingId);
  const dates = useMemo(() => stayDates(booking), [booking]);
  const slots = s?.[`${meal}_slots`] || [];
  const total = menu.reduce((sum, m) => sum + (qty[m.id] || 0) * m.price, 0);

  const submit = async () => {
    setBusy(true);
    try {
      const items = Object.entries(qty).filter(([, q]) => q > 0).map(([menu_item_id, q]) => ({ menu_item_id, qty: q }));
      await api.post("/food-orders", { booking_id: bookingId, meal_type: meal, meal_date: mealDate, meal_time: time, items, notes });
      toast.success("Meal ordered. It is added to your room bill.");
      navigate("/account?tab=food");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (!bookings) return <div className="h-screen" />;
  if (!bookings.length) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center" data-testid="order-food-no-booking">
        <h1 className="font-display text-3xl font-semibold">Book a room first</h1>
        <p className="mt-3 text-muted-foreground">Meals can be ordered for an active room booking and are added to that room's bill.</p>
        <Button className="mt-6" asChild><Link to="/rooms">See rooms</Link></Button>
      </div>
    );
  }
  const groups = groupMenu(menu);
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 lg:grid-cols-[1.4fr_1fr] lg:px-8" data-testid="order-food-page">
      <Seo title="Order food" />
      <div>
        <h1 className="font-display text-4xl font-semibold tracking-tight">Order a meal</h1>
        <div className="mt-8 space-y-10">
          {Object.entries(groups).map(([cat, list]) => (
            <section key={cat}>
              <h2 className="font-display text-xl font-semibold">{cat}</h2>
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {list.map((m) => (
                  <li key={m.id} className="flex items-center gap-4 py-3">
                    <div className="min-w-0 flex-1"><p className="flex items-center gap-2 font-medium"><VegMark veg={m.veg} />{m.name}</p><p className="text-sm tabular-nums text-muted-foreground">{inr(m.price)}</p></div>
                    <Qty id={m.id} value={qty[m.id] || 0} onChange={(v) => setQty({ ...qty, [m.id]: v })} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <div className="space-y-4 rounded-lg border border-border bg-white p-5 lg:sticky lg:top-24 lg:self-start" data-testid="order-food-summary">
        <div className="space-y-1.5">
          <Label>Room booking</Label>
          <Select value={bookingId} onValueChange={(v) => { setBookingId(v); setMealDate(""); }}>
            <SelectTrigger data-testid="order-booking-select"><SelectValue placeholder="Choose booking" /></SelectTrigger>
            <SelectContent>{bookings.map((b) => <SelectItem key={b.id} value={b.id}>{b.booking_no} · {b.item_name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Meal</Label>
          <div className="flex gap-2">{MEALS.map((m) => <button key={m} type="button" onClick={() => { setMeal(m); setTime(""); }} data-testid={`meal-type-${m}`} className={`rounded-full border px-3 py-1 text-sm capitalize ${meal === m ? "border-primary bg-[#e8f2ed] text-primary" : "border-border"}`}>{m}</button>)}</div>
        </div>
        <div className="space-y-1.5">
          <Label>Date</Label>
          <Select value={mealDate} onValueChange={setMealDate}>
            <SelectTrigger data-testid="order-date-select"><SelectValue placeholder="Choose date" /></SelectTrigger>
            <SelectContent>{dates.map((d) => <SelectItem key={d} value={d}>{fmtDate(d)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Time</Label>
          <div className="flex flex-wrap gap-2">{slots.map((t) => <button key={t} type="button" onClick={() => setTime(t)} data-testid={`meal-time-${t}`} className={`rounded-md border px-3 py-1.5 text-sm tabular-nums ${time === t ? "border-primary bg-[#e8f2ed] text-primary" : "border-border"}`}>{t}</button>)}</div>
        </div>
        <div className="space-y-1.5"><Label htmlFor="fnotes">Notes (spice level, allergies)</Label><Textarea id="fnotes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} data-testid="order-notes-input" /></div>
        <div className="flex items-center justify-between border-t border-border pt-4">
          <span className="text-sm text-muted-foreground">Added to room bill</span>
          <span className="text-xl font-semibold tabular-nums" data-testid="order-food-total">{inr(total)}</span>
        </div>
        <Button className="h-11 w-full" disabled={!total || !mealDate || !time || !bookingId || busy} onClick={submit} data-testid="order-food-submit-btn">{busy ? "Ordering..." : "Place order"}</Button>
      </div>
    </div>
  );
}
