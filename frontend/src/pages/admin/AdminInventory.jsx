import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Minus, Plus, CalendarRange, LayoutList, Layers, Ban } from "lucide-react";
import { api, imgUrl, inr, errMsg, todayISO, addDays } from "@/lib/api";
import { PageHeader } from "@/components/admin/AdminLayout";
import { BulkDialog } from "@/components/admin/InventoryBulk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

const DAYS = 14;
const dayLabel = (d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" });
const sellable = (c) => !c.blocked && c.left > 0;

const DateStrip = ({ dates, rooms, selected, onSelect }) => (
  <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0" data-testid="inventory-date-strip">
    {dates.map((d) => {
      const ok = rooms.some((r) => r.active && sellable(r.days[d]));
      return (
        <button key={d} onClick={() => onSelect(d)} data-testid={`inv-date-${d}`}
          className={`w-[84px] shrink-0 rounded-md border px-2 py-2 text-center text-sm transition-colors ${selected === d ? "border-primary bg-[#e8f2ed]" : "border-border bg-white hover:bg-secondary"}`}>
          <span className="block font-medium">{dayLabel(d)}</span>
          <span className={`text-xs font-medium ${ok ? "text-primary" : "text-destructive"}`}>{ok ? "Sellable" : "Non Sel."}</span>
        </button>
      );
    })}
  </div>
);

const RoomDay = ({ room, date, onSave }) => {
  const c = room.days[date];
  const [rate, setRate] = useState(c.price);
  useEffect(() => {
    setRate(c.price);
  }, [c.price]);
  const open = !c.blocked && room.active;
  return (
    <div className="rounded-lg border border-border bg-white" data-testid={`inv-room-${room.id}`}>
      <div className="flex items-center gap-3 p-4">
        {room.image ? <img src={imgUrl(room.image)} alt={room.name} className="h-12 w-12 rounded-full object-cover" /> : <span className="h-12 w-12 rounded-full bg-secondary" />}
        <p className="min-w-0 flex-1 font-semibold">{room.name}</p>
        <span className={`text-sm font-medium ${open ? "text-primary" : "text-destructive"}`} data-testid={`inv-status-${room.id}`}>{open ? "Open" : "Blocked"}</span>
        <Switch checked={!c.blocked} onCheckedChange={(v) => onSave(room.id, { blocked: !v })} data-testid={`inv-toggle-${room.id}`} aria-label="Open for booking" />
      </div>
      {!room.active && <p className="px-4 pb-3 text-sm text-[#b26a00]">This room is hidden from the website. Turn on "Show on website" in Rooms & dates.</p>}
      {room.active && c.blocked && <p className="px-4 pb-3 text-sm text-[#b26a00]">Room is not sellable on this date. Turn it on to allow bookings.</p>}
      {room.active && !c.blocked && c.left <= 0 && <p className="px-4 pb-3 text-sm text-[#b26a00]">Sold out. Add inventory to sell more rooms.</p>}
      <div className="space-y-4 border-t border-dashed border-border p-4">
        <div className="flex items-center justify-between gap-4">
          <div><p className="font-medium">Inventory available</p><p className="text-xs text-muted-foreground" data-testid={`inv-booked-${room.id}`}>{c.booked} booked · {c.left} left to sell</p></div>
          <div className="flex items-center overflow-hidden rounded-md border border-input">
            <button aria-label="Less inventory" disabled={c.total <= 0} onClick={() => onSave(room.id, { inventory: c.total - 1 })} data-testid={`inv-minus-${room.id}`} className="grid h-10 w-10 place-items-center hover:bg-secondary disabled:opacity-30"><Minus className="h-4 w-4" /></button>
            <span className="w-12 border-x border-input text-center text-lg tabular-nums" data-testid={`inv-count-${room.id}`}>{c.total}</span>
            <button aria-label="More inventory" onClick={() => onSave(room.id, { inventory: c.total + 1 })} data-testid={`inv-plus-${room.id}`} className="grid h-10 w-10 place-items-center hover:bg-secondary"><Plus className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="font-medium">Room rate</p><p className="text-xs text-muted-foreground">{c.rate != null ? "Special rate for this date" : `Standard ${inr(room.price_per_night)} (weekend/festival rules applied)`}</p></div>
          <div className="flex items-center gap-2">
            <Input type="number" min="0" value={rate} onChange={(e) => setRate(e.target.value)} className="w-28 text-right tabular-nums" data-testid={`inv-rate-${room.id}`} />
            <Button size="sm" disabled={Number(rate) === c.price || rate === ""} onClick={() => onSave(room.id, { rate: Number(rate) })} data-testid={`inv-rate-save-${room.id}`}>Save</Button>
            {c.rate != null && <Button size="sm" variant="ghost" onClick={() => onSave(room.id, { reset_rate: true })} data-testid={`inv-rate-reset-${room.id}`}>Reset</Button>}
          </div>
        </div>
      </div>
    </div>
  );
};

const CalendarGrid = ({ dates, rooms, onPick, blockMode, onToggle }) => (
  <div className="overflow-x-auto rounded-lg border border-border bg-white" data-testid="inventory-calendar-grid">
    <table className="w-full min-w-[900px] text-xs">
      <thead><tr className="bg-secondary"><th className="sticky left-0 bg-secondary px-3 py-2 text-left">Room</th>{dates.map((d) => <th key={d} className="px-1 py-2 font-medium">{dayLabel(d)}</th>)}</tr></thead>
      <tbody>
        {rooms.map((r) => (
          <tr key={r.id} className="border-t border-border">
            <td className="sticky left-0 bg-white px-3 py-2 text-sm font-medium">{r.name}</td>
            {dates.map((d) => {
              const c = r.days[d];
              return (
                <td key={d} className="p-1">
                  <button onClick={() => (blockMode ? onToggle(r.id, d, !c.blocked) : onPick(d))} data-testid={`grid-${r.id}-${d}`} className={`w-full rounded px-1 py-1.5 text-center tabular-nums ${c.blocked ? "bg-[#f9dedc] text-[#410e0b]" : c.left <= 0 ? "bg-[#fef0cd] text-[#5e4200]" : "bg-[#e8f2ed] text-[#0e3428]"}`}>
                    <span className="block font-semibold">{c.blocked ? "Closed" : `${c.left}/${c.total}`}</span>
                    <span className="block">{inr(c.price)}{c.rate != null ? "*" : ""}</span>
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
    <p className="p-3 text-xs text-muted-foreground">{blockMode ? "Quick block is ON: tap any cell to close or reopen that room on that date." : "Rooms left / total inventory. * = special rate for that date. Tap a cell to edit that day."}</p>
  </div>
);

export default function AdminInventory() {
  const [start, setStart] = useState(todayISO());
  const [selected, setSelected] = useState(todayISO());
  const [data, setData] = useState(null);
  const [view, setView] = useState("day");
  const [bulk, setBulk] = useState(null);
  const [blockMode, setBlockMode] = useState(false);

  const toggleCell = async (roomId, d, blocked) => {
    try {
      await api.put("/admin/inventory", { room_ids: [roomId], start: d, end: d, blocked });
      await load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const load = useCallback(() => {
    const key = start;
    return api.get("/admin/inventory", { params: { start: key, days: DAYS } }).then((r) => {
      if (r.data.dates[0] === key) setData(r.data);
    });
  }, [start]);
  useEffect(() => {
    load();
  }, [load]);

  const save = async (roomId, change) => {
    try {
      await api.put("/admin/inventory", { room_ids: [roomId], start: selected, end: selected, ...change });
      await load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const shift = (n) => {
    const s = addDays(start, n);
    setData(null);
    setStart(s);
    setSelected(s);
  };

  return (
    <div data-testid="admin-inventory-page">
      <PageHeader title="Rates & inventory" sub="Open or close rooms, set how many you can sell, and set the price for each date."
        action={<div className="flex flex-wrap gap-2">
          <Button variant={view === "day" ? "default" : "outline"} onClick={() => setView("day")} data-testid="inv-view-day"><LayoutList className="mr-1.5 h-4 w-4" />Day view</Button>
          <Button variant={view === "grid" ? "default" : "outline"} onClick={() => setView("grid")} data-testid="inv-view-grid"><CalendarRange className="mr-1.5 h-4 w-4" />Calendar view</Button>
          <Button variant="outline" onClick={() => setBulk("block")} data-testid="inv-block-dates-btn"><Ban className="mr-1.5 h-4 w-4" />Block dates</Button>
          <Button variant="outline" onClick={() => setBulk("all")} data-testid="inv-bulk-btn"><Layers className="mr-1.5 h-4 w-4" />Bulk update</Button>
        </div>} />
      <div className="mb-4 flex items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Previous days" onClick={() => shift(-DAYS)} disabled={start <= todayISO()} data-testid="inv-prev-btn"><ChevronLeft className="h-4 w-4" /></Button>
        <Input type="date" value={start} min={todayISO()} onChange={(e) => { if (e.target.value) { setData(null); setStart(e.target.value); setSelected(e.target.value); } }} className="w-44" data-testid="inv-start-input" />
        <Button variant="outline" size="icon" aria-label="Next days" onClick={() => shift(DAYS)} data-testid="inv-next-btn"><ChevronRight className="h-4 w-4" /></Button>
      </div>
      {data && data.dates.includes(selected) && (view === "day" ? (
        <>
          <DateStrip dates={data.dates} rooms={data.rooms} selected={selected} onSelect={setSelected} />
          {!data.rooms.some((r) => r.active && sellable(r.days[selected])) && <p className="my-4 rounded-md bg-[#fde3d3] px-4 py-3 text-sm font-medium text-[#6b2b0c]" data-testid="inv-not-sellable-banner">Property not sellable on this date. Open a room or add inventory.</p>}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">{data.rooms.map((r) => <RoomDay key={r.id} room={r} date={selected} onSave={save} />)}</div>
        </>
      ) : (
        <>
          <label className="mb-3 flex w-fit items-center gap-2 rounded-md border border-border bg-white px-3 py-2 text-sm" data-testid="inv-quick-block-toggle">
            <Switch checked={blockMode} onCheckedChange={setBlockMode} data-testid="inv-quick-block-switch" />Quick block mode
          </label>
          <CalendarGrid dates={data.dates} rooms={data.rooms} blockMode={blockMode} onToggle={toggleCell} onPick={(d) => { setSelected(d); setView("day"); }} />
        </>
      ))}
      {bulk && data && <BulkDialog rooms={data.rooms} mode={bulk} onClose={() => setBulk(null)} onDone={() => { setBulk(null); load(); }} />}
    </div>
  );
}
