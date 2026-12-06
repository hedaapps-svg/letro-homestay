import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, inr, fmtDate, todayISO, errMsg } from "@/lib/api";
import { PageHeader } from "@/components/admin/AdminLayout";
import { StatusPill } from "@/components/site/StatusPill";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const MEALS = ["breakfast", "lunch", "dinner"];
const STATUSES = ["placed", "preparing", "served", "cancelled"];

export default function AdminFoodOrders() {
  const [date, setDate] = useState(todayISO());
  const [rows, setRows] = useState([]);
  const load = () => api.get("/admin/food-orders", { params: date ? { meal_date: date } : { upcoming: true } }).then((r) => setRows(r.data));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const setStatus = async (o, status) => {
    try {
      await api.post(`/admin/food-orders/${o.id}/status`, { status });
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div data-testid="admin-food-orders-page">
      <PageHeader title="Food orders" sub="Meals ordered by staying guests. They are added to the room bill."
        action={<div className="flex gap-2"><Button variant={date ? "outline" : "default"} onClick={() => setDate("")} data-testid="food-upcoming-btn">All upcoming</Button><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" data-testid="food-date-filter" /></div>} />
      <div className="grid gap-6 lg:grid-cols-3">
        {MEALS.map((m) => {
          const list = rows.filter((o) => o.meal_type === m).sort((a, b) => a.meal_time.localeCompare(b.meal_time));
          return (
            <section key={m} className="rounded-lg border border-border bg-white" data-testid={`food-column-${m}`}>
              <h2 className="border-b border-border px-4 py-3 font-semibold capitalize">{m} <span className="text-sm font-normal text-muted-foreground">({list.length})</span></h2>
              <div className="divide-y divide-border">
                {!list.length && <p className="p-4 text-sm text-muted-foreground">No orders.</p>}
                {list.map((o) => (
                  <div key={o.id} className="space-y-2 p-4" data-testid={`food-order-${o.id}`}>
                    <div className="flex items-center justify-between"><p className="font-medium tabular-nums">{o.meal_time} · {fmtDate(o.meal_date)}</p><StatusPill status={o.status} /></div>
                    <p className="text-sm">{o.guest_name} · {o.room_name} <span className="text-xs text-muted-foreground">({o.booking_no})</span></p>
                    <ul className="text-sm text-muted-foreground">{o.items.map((i, k) => <li key={k}>{i.qty} × {i.name}</li>)}</ul>
                    {o.notes && <p className="text-xs italic text-muted-foreground">"{o.notes}"</p>}
                    <div className="flex items-center justify-between">
                      <span className="font-semibold tabular-nums">{inr(o.total)}</span>
                      <select value={o.status} onChange={(e) => setStatus(o, e.target.value)} className="h-8 rounded-md border border-input bg-white px-2 text-sm" data-testid={`food-status-${o.id}`}>
                        {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
