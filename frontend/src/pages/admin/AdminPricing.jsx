import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const SeasonRow = ({ s, i, onChange, onRemove }) => (
  <div className="grid gap-2 border-b border-border py-3 sm:grid-cols-[1.4fr_1fr_1fr_110px_auto] sm:items-end" data-testid={`season-row-${i}`}>
    <div className="space-y-1"><Label>Name</Label><Input value={s.name} onChange={(e) => onChange({ ...s, name: e.target.value })} placeholder="e.g. Losar / New Year" data-testid={`season-name-${i}`} /></div>
    <div className="space-y-1"><Label>From</Label><Input type="date" value={s.start} onChange={(e) => onChange({ ...s, start: e.target.value })} data-testid={`season-start-${i}`} /></div>
    <div className="space-y-1"><Label>To</Label><Input type="date" value={s.end} min={s.start} onChange={(e) => onChange({ ...s, end: e.target.value })} data-testid={`season-end-${i}`} /></div>
    <div className="space-y-1"><Label>Increase %</Label><Input type="number" min="1" max="500" value={s.percent} onChange={(e) => onChange({ ...s, percent: e.target.value })} data-testid={`season-percent-${i}`} /></div>
    <Button variant="ghost" size="icon" aria-label="Remove season" onClick={onRemove} data-testid={`season-remove-${i}`}><Trash2 className="h-4 w-4" /></Button>
  </div>
);

export default function AdminPricing() {
  const { refreshSettings } = useApp();
  const [days, setDays] = useState(null);
  const [seasons, setSeasons] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/settings").then(({ data }) => {
      setDays(data.weekend_days || []);
      setSeasons(data.seasons || []);
    });
  }, []);

  const toggle = (d) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]);

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await api.put("/admin/settings", { weekend_days: days, seasons: seasons.map((s) => ({ ...s, percent: Number(s.percent) })) });
      setSeasons(data.seasons);
      await refreshSettings();
      toast.success("Pricing saved");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (days === null) return null;
  return (
    <div data-testid="admin-pricing-page">
      <PageHeader title="Weekend & festival pricing" sub="Applies to new bookings. Existing bookings keep their price."
        action={<Button onClick={save} disabled={busy} data-testid="save-pricing-btn">{busy ? "Saving..." : "Save pricing"}</Button>} />
      <section className="mb-6 max-w-3xl rounded-lg border border-border bg-white p-5">
        <h2 className="font-semibold">Weekend nights</h2>
        <p className="mt-1 text-sm text-muted-foreground">Pick the nights that use each room's weekend price (set the weekend price in Rooms & dates). A night is the date you sleep there, e.g. Saturday = Saturday night.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {DAYS.map((d, i) => (
            <button key={d} type="button" onClick={() => toggle(i)} data-testid={`weekend-day-${d.toLowerCase()}`}
              className={`rounded-full border px-4 py-1.5 text-sm ${days.includes(i) ? "border-primary bg-primary text-white" : "border-border"}`}>{d}</button>
          ))}
        </div>
      </section>
      <section className="max-w-3xl rounded-lg border border-border bg-white p-5">
        <h2 className="font-semibold">Festival & season prices</h2>
        <p className="mt-1 text-sm text-muted-foreground">Raise all room prices by a % between two dates (both days included). If seasons overlap, the higher % is used.</p>
        {!seasons.length && <p className="mt-4 text-sm text-muted-foreground">No seasons yet.</p>}
        {seasons.map((s, i) => (
          <SeasonRow key={i} s={s} i={i} onChange={(v) => setSeasons(seasons.map((x, j) => (j === i ? v : x)))} onRemove={() => setSeasons(seasons.filter((_, j) => j !== i))} />
        ))}
        <Button variant="outline" className="mt-4" onClick={() => setSeasons([...seasons, { name: "", start: "", end: "", percent: 20 }])} data-testid="add-season-btn"><Plus className="mr-1.5 h-4 w-4" />Add season</Button>
      </section>
    </div>
  );
}
