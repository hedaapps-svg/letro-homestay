import { useState } from "react";
import { toast } from "sonner";
import { api, errMsg, todayISO, addDays } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const Chip = ({ on, onClick, children, testId }) => (
  <button type="button" onClick={onClick} data-testid={testId} className={`rounded-full border px-3 py-1 text-sm ${on ? "border-primary bg-primary text-white" : "border-border"}`}>{children}</button>
);

export const BulkDialog = ({ rooms, onClose, onDone, mode = "all" }) => {
  const blockOnly = mode === "block";
  const [ids, setIds] = useState(blockOnly ? [] : rooms.map((r) => r.id));
  const [start, setStart] = useState(todayISO());
  const [end, setEnd] = useState(blockOnly ? todayISO() : addDays(todayISO(), 30));
  const [weekdays, setWeekdays] = useState([]);
  const [inventory, setInventory] = useState("");
  const [rate, setRate] = useState("");
  const [resetRate, setResetRate] = useState(false);
  const [status, setStatus] = useState(blockOnly ? "close" : "same");
  const [busy, setBusy] = useState(false);

  const toggle = (list, set, v) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const submit = async () => {
    if (blockOnly && status === "close" && !window.confirm(`Close ${ids.length} room(s) from ${start} to ${end}? Guests won't be able to book them.`)) return;
    setBusy(true);
    try {
      const body = { room_ids: ids, start, end, weekdays, reset_rate: resetRate };
      if (inventory !== "") body.inventory = Number(inventory);
      if (rate !== "" && !resetRate) body.rate = Number(rate);
      if (status !== "same") body.blocked = status === "close";
      const { data } = await api.put("/admin/inventory", body);
      toast.success(`Updated ${data.updated} room-nights`);
      onDone();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto" data-testid="inv-bulk-dialog">
        <DialogHeader><DialogTitle>{blockOnly ? "Block or unblock rooms on dates" : "Bulk update rates & inventory"}</DialogTitle></DialogHeader>
        <div className="space-y-5">
          <div className="space-y-2">
            <Label>Rooms</Label>
            {rooms.map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm"><Checkbox checked={ids.includes(r.id)} onCheckedChange={() => toggle(ids, setIds, r.id)} data-testid={`bulk-room-${r.id}`} />{r.name}</label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>From</Label><Input type="date" value={start} min={todayISO()} onChange={(e) => setStart(e.target.value)} data-testid="bulk-start-input" /></div>
            <div className="space-y-1"><Label>To</Label><Input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} data-testid="bulk-end-input" /></div>
          </div>
          <div className="space-y-2">
            <Label>Only on these days (leave empty for every day)</Label>
            <div className="flex flex-wrap gap-1.5">{WEEK.map((w, i) => <Chip key={w} on={weekdays.includes(i)} onClick={() => toggle(weekdays, setWeekdays, i)} testId={`bulk-weekday-${w.toLowerCase()}`}>{w}</Chip>)}</div>
          </div>
          <div className="space-y-2">
            <Label>Open / close</Label>
            <div className="flex flex-wrap gap-1.5">
              {(blockOnly ? [["close", "Block (close)"], ["open", "Unblock (open)"]] : [["same", "No change"], ["open", "Open"], ["close", "Close (block)"]]).map(([v, l]) => <Chip key={v} on={status === v} onClick={() => setStatus(v)} testId={`bulk-status-${v}`}>{l}</Chip>)}
            </div>
          </div>
          {!blockOnly && <>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Inventory (rooms to sell)</Label><Input type="number" min="0" placeholder="No change" value={inventory} onChange={(e) => setInventory(e.target.value)} data-testid="bulk-inventory-input" /></div>
            <div className="space-y-1"><Label>Rate per night (₹)</Label><Input type="number" min="0" placeholder="No change" value={rate} disabled={resetRate} onChange={(e) => setRate(e.target.value)} data-testid="bulk-rate-input" /></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={resetRate} onCheckedChange={(v) => setResetRate(!!v)} data-testid="bulk-reset-rate" />Go back to standard price (weekend & festival rules)</label>
          </>}
        </div>
        <DialogFooter><Button onClick={submit} disabled={busy || !ids.length || !start || !end} data-testid="bulk-apply-btn">{busy ? "Updating..." : "Apply"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
