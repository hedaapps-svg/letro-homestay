import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api, addDays, todayISO } from "@/lib/api";

const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const monthStartOf = (iso) => `${iso.slice(0, 7)}-01`;
const daysInMonth = (ms) => new Date(Number(ms.slice(0, 4)), Number(ms.slice(5, 7)), 0).getDate();
const shiftMonth = (ms, n) => {
  const d = new Date(Number(ms.slice(0, 4)), Number(ms.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};

const cellClass = (status, selected, inRange) => {
  if (selected) return "bg-primary text-white";
  if (inRange) return "bg-[#e8f2ed] text-[#0e3428]";
  if (status === "available") return "bg-white hover:bg-[#e8f2ed] text-foreground";
  if (status === "booked") return "bg-[#f9dedc] text-[#410e0b]/70 line-through";
  if (status === "blocked") return "bg-[#ecebe7] text-[#5a6058] line-through";
  return "bg-transparent text-muted-foreground/40";
};

export const AvailabilityCalendar = ({ roomId, mode = "select", checkIn, checkOut, onSelect, onToggleBlock, refreshKey }) => {
  const [month, setMonth] = useState(monthStartOf(checkIn || todayISO()));
  const [data, setData] = useState({});
  const [prices, setPrices] = useState({});

  useEffect(() => {
    api.get(`/rooms/${roomId}/availability`, { params: { start: month, days: daysInMonth(month) } })
      .then(({ data: d }) => {
        setData((prev) => ({ ...prev, ...d.dates }));
        setPrices((prev) => ({ ...prev, ...d.prices }));
      })
      .catch(() => {});
  }, [roomId, month, refreshKey]);

  const rangeOk = (a, b) => {
    for (let d = a; d < b; d = addDays(d, 1)) if (data[d] && data[d] !== "available") return false;
    return true;
  };

  const click = (d) => {
    const st = data[d];
    if (mode === "block") {
      if (st !== "past" && st !== "booked") onToggleBlock?.(d, st !== "blocked");
      return;
    }
    if (checkIn && !checkOut && d > checkIn) {
      if (rangeOk(checkIn, d)) onSelect({ checkIn, checkOut: d });
      else onSelect({ checkIn: st === "available" ? d : null, checkOut: null });
      return;
    }
    if (st === "available") onSelect({ checkIn: d, checkOut: null });
  };

  const offset = (new Date(`${month}T00:00:00`).getDay() + 6) % 7;
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => addDays(month, i));
  const label = new Date(`${month}T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const canPrev = month > monthStartOf(todayISO());

  return (
    <div data-testid="availability-calendar" className="rounded-lg border border-border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <button type="button" aria-label="Previous month" data-testid="calendar-prev-btn" disabled={!canPrev} onClick={() => setMonth(shiftMonth(month, -1))} className="rounded-md p-2 hover:bg-secondary disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
        <p className="text-sm font-semibold" data-testid="calendar-month-label">{label}</p>
        <button type="button" aria-label="Next month" data-testid="calendar-next-btn" onClick={() => setMonth(shiftMonth(month, 1))} className="rounded-md p-2 hover:bg-secondary"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {WEEK.map((w) => <div key={w} className="py-1">{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: offset }).map((_, i) => <div key={`e${i}`} />)}
        {days.map((d) => {
          const selected = d === checkIn || d === checkOut;
          const inRange = checkIn && checkOut && d > checkIn && d < checkOut;
          return (
            <button type="button" key={d} data-testid={`calendar-day-${d}`} data-status={data[d] || "loading"} onClick={() => click(d)}
              className={`flex h-12 flex-col items-center justify-center rounded-md text-sm tabular-nums transition-colors ${cellClass(data[d], selected, inRange)}`}>
              <span>{Number(d.slice(8))}</span>
              {data[d] === "available" && prices[d] != null && <span className={`text-[10px] leading-none ${selected ? "text-white/80" : "text-muted-foreground"}`}>{prices[d] >= 1000 ? `${(prices[d] / 1000).toFixed(1).replace(/\.0$/, "")}k` : prices[d]}</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm border border-border bg-white" />Available</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-[#f9dedc]" />Booked</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-[#ecebe7]" />Closed</span>
        {mode === "select" && <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-primary" />Your dates</span>}
      </div>
    </div>
  );
};
