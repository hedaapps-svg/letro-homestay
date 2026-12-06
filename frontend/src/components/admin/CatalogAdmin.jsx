import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, CalendarDays } from "lucide-react";
import { api, imgUrl, inr, errMsg } from "@/lib/api";
import { PageHeader } from "@/components/admin/AdminLayout";
import { FieldsForm, cleanLists } from "@/components/admin/FieldsForm";
import { AvailabilityCalendar } from "@/components/site/AvailabilityCalendar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription } from "@/components/ui/alert-dialog";

const BlockDialog = ({ room, onClose }) => {
  const [key, setKey] = useState(0);
  const toggle = async (d, block) => {
    try {
      await api.post(`/admin/rooms/${room.id}/block`, { dates: [d], blocked: block });
      setKey((k) => k + 1);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Open / close dates · {room.name}</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Tap a date to close it for booking. Tap again to open it. Booked dates can't be closed.</p>
        <AvailabilityCalendar roomId={room.id} mode="block" onToggleBlock={toggle} refreshKey={key} />
      </DialogContent>
    </Dialog>
  );
};

export default function CatalogAdmin({ kind, title, sub, addLabel, fields, defaults, priceKey, priceSuffix, extraMeta }) {
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [blocking, setBlocking] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get(`/admin/catalog/${kind}`).then((r) => setItems(r.data));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const save = async () => {
    setBusy(true);
    try {
      const body = cleanLists(fields, editing);
      if (editing.id) await api.put(`/admin/catalog/${kind}/${editing.id}`, body);
      else await api.post(`/admin/catalog/${kind}`, body);
      toast.success("Saved");
      setEditing(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    await api.delete(`/admin/catalog/${kind}/${deleting.id}`);
    toast.success("Removed");
    setDeleting(null);
    load();
  };

  return (
    <div data-testid={`admin-${kind}-page`}>
      <PageHeader title={title} sub={sub} action={<Button onClick={() => setEditing({ ...defaults })} data-testid={`add-${kind}-btn`}><Plus className="mr-1.5 h-4 w-4" />{addLabel}</Button>} />
      {!items.length && <p className="rounded-lg border border-dashed border-border p-8 text-center text-muted-foreground">Nothing here yet. Add your first one.</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((it) => {
          const img = it.images?.[0] || it.image;
          const active = it.active ?? it.available;
          return (
            <div key={it.id} className="overflow-hidden rounded-lg border border-border bg-white" data-testid={`admin-${kind}-item-${it.id}`}>
              {kind !== "menu" && <div className="aspect-[16/9] bg-secondary">{img && <img src={imgUrl(img)} alt={it.name} className="h-full w-full object-cover" />}</div>}
              <div className="flex gap-3 p-4">
                {kind === "menu" && img && <img src={imgUrl(img)} alt={it.name} className="h-14 w-14 rounded-md object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{it.name}</p>
                  <p className="text-sm tabular-nums text-primary">{inr(it[priceKey])} {priceSuffix}</p>
                  <p className="text-xs text-muted-foreground">{extraMeta(it)}{!active && " · Hidden"}</p>
                </div>
              </div>
              <div className="flex gap-1 border-t border-border p-2">
                <Button size="sm" variant="ghost" onClick={() => setEditing(it)} data-testid={`edit-${kind}-${it.id}`}><Pencil className="mr-1 h-3.5 w-3.5" />Edit</Button>
                {kind === "rooms" && <Button size="sm" variant="ghost" onClick={() => setBlocking(it)} data-testid={`block-dates-${it.id}`}><CalendarDays className="mr-1 h-3.5 w-3.5" />Dates</Button>}
                <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={() => setDeleting(it)} data-testid={`delete-${kind}-${it.id}`}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <Dialog open onOpenChange={() => setEditing(null)}>
          <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
            <DialogHeader><DialogTitle>{editing.id ? `Edit ${editing.name}` : addLabel}</DialogTitle></DialogHeader>
            <FieldsForm fields={fields} value={editing} onChange={setEditing} />
            <DialogFooter><Button onClick={save} disabled={busy} data-testid={`save-${kind}-btn`}>{busy ? "Saving..." : "Save"}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {blocking && <BlockDialog room={blocking} onClose={() => setBlocking(null)} />}
      <AlertDialog open={!!deleting} onOpenChange={() => setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Remove {deleting?.name}?</AlertDialogTitle><AlertDialogDescription>It will disappear from the website. Past bookings stay in your records.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep</AlertDialogCancel><AlertDialogAction onClick={remove} data-testid="confirm-delete-btn">Remove</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export const AdminRooms = () => (
  <CatalogAdmin kind="rooms" title="Rooms & dates" sub="Edit rooms, photos and prices. Use Dates to close days for booking." addLabel="Add room" priceKey="price_per_night" priceSuffix="/ night"
    extraMeta={(r) => `${r.units} unit(s) · up to ${r.capacity} guests`}
    defaults={{ name: "", description: "", price_per_night: 0, weekend_price: 0, capacity: 2, units: 1, bed_type: "", amenities: [], images: [], active: true, sort_order: 0 }}
    fields={[
      { name: "name", label: "Room name" }, { name: "price_per_night", label: "Price per night (₹)", type: "number" },
      { name: "weekend_price", label: "Weekend price per night (₹, 0 = same)", type: "number", hint: "Choose which nights are weekend in Pricing" },
      { name: "capacity", label: "Max guests", type: "number" }, { name: "units", label: "How many rooms of this type", type: "number" },
      { name: "bed_type", label: "Bed type" }, { name: "sort_order", label: "Display order", type: "number" },
      { name: "description", label: "Description", type: "textarea", rows: 4 }, { name: "amenities", label: "Amenities", type: "list" },
      { name: "images", label: "Photos (first is cover)", type: "images" }, { name: "active", label: "Show on website", type: "switch" },
    ]} />
);

export const AdminTours = () => (
  <CatalogAdmin kind="tours" title="Treks & tours" sub="Edit packages, prices, photos and available dates." addLabel="Add tour package" priceKey="price_per_person" priceSuffix="/ person"
    extraMeta={(t) => `${t.duration} · ${t.dates?.length || 0} date(s)`}
    defaults={{ name: "", description: "", itinerary: "", price_per_person: 0, duration: "", difficulty: "Easy", category: "Trek", max_group: 10, dates: [], inclusions: [], images: [], active: true, sort_order: 0 }}
    fields={[
      { name: "name", label: "Package name" }, { name: "price_per_person", label: "Price per person (₹)", type: "number" },
      { name: "duration", label: "Duration (e.g. 2 days / 1 night)" }, { name: "max_group", label: "Seats per date", type: "number" },
      { name: "difficulty", label: "Difficulty", type: "select", options: ["Easy", "Moderate", "Hard"] }, { name: "category", label: "Type", type: "select", options: ["Trek", "Tour", "Experience"] },
      { name: "description", label: "Description", type: "textarea", rows: 4 }, { name: "itinerary", label: "Itinerary (one step per line)", type: "textarea", rows: 4 },
      { name: "inclusions", label: "What's included", type: "list" }, { name: "dates", label: "Available dates", type: "dates" },
      { name: "images", label: "Photos (first is cover)", type: "images" }, { name: "active", label: "Show on website", type: "switch" },
    ]} />
);

export const AdminMenu = () => (
  <CatalogAdmin kind="menu" title="Food menu" sub="Edit dishes and prices guests can order to their room." addLabel="Add dish" priceKey="price" priceSuffix=""
    extraMeta={(m) => `${m.category} · ${m.veg ? "Veg" : "Non-veg"}`}
    defaults={{ name: "", description: "", price: 0, category: "Lunch", veg: true, image: "", available: true, sort_order: 0 }}
    fields={[
      { name: "name", label: "Dish name" }, { name: "price", label: "Price (₹)", type: "number" },
      { name: "category", label: "Category", type: "select", options: ["Breakfast", "Lunch", "Dinner", "Snacks", "Beverages"] }, { name: "sort_order", label: "Display order", type: "number" },
      { name: "description", label: "Description", type: "textarea", rows: 2 }, { name: "image", label: "Photo", type: "image" },
      { name: "veg", label: "Vegetarian", type: "switch" }, { name: "available", label: "Available to order", type: "switch" },
    ]} />
);
