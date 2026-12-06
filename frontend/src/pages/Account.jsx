import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api, inr, fmtDate, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Seo } from "@/components/site/Seo";
import { StatusPill } from "@/components/site/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const BookingRow = ({ b, reload }) => {
  const cancel = async () => {
    try {
      await api.post(`/bookings/${b.id}/cancel`);
      toast.success("Booking cancelled");
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const canFood = b.type === "room" && ["payment_submitted", "confirmed"].includes(b.status);
  return (
    <div className="rounded-lg border border-border bg-white p-5" data-testid={`my-booking-${b.booking_no}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs tabular-nums text-muted-foreground">{b.booking_no}</p>
          <p className="text-lg font-semibold">{b.item_name}</p>
          <p className="text-sm tabular-nums text-muted-foreground">{b.type === "room" ? `${fmtDate(b.check_in)} → ${fmtDate(b.check_out)} · ${b.nights} night(s)` : `${fmtDate(b.tour_date)} · ${b.guests} people`}</p>
        </div>
        <div className="text-right">
          <StatusPill status={b.status} testId={`my-booking-status-${b.booking_no}`} />
          <p className="mt-2 text-lg font-semibold tabular-nums">{inr(b.amount)}</p>
        </div>
      </div>
      {b.admin_note && <p className="mt-3 text-sm text-muted-foreground">Host note: {b.admin_note}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {["pending_payment", "rejected"].includes(b.status) && <Button size="sm" asChild data-testid={`pay-booking-${b.booking_no}`}><Link to={`/pay/${b.id}`}>Pay now</Link></Button>}
        {canFood && <Button size="sm" variant="outline" asChild data-testid={`order-food-${b.booking_no}`}><Link to={`/order-food?booking=${b.id}`}>Order food</Link></Button>}
        {b.status !== "cancelled" && <Button size="sm" variant="outline" asChild data-testid={`invoice-${b.booking_no}`}><Link to={`/invoice/${b.id}`}>Invoice</Link></Button>}
        {b.status === "pending_payment" && <Button size="sm" variant="ghost" onClick={cancel} data-testid={`cancel-booking-${b.booking_no}`}>Cancel</Button>}
      </div>
    </div>
  );
};

const FoodRow = ({ o, reload }) => {
  const cancel = async () => {
    try {
      await api.post(`/food-orders/${o.id}/cancel`);
      toast.success("Order cancelled");
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white p-4" data-testid={`my-food-order-${o.id}`}>
      <div>
        <p className="font-medium capitalize">{o.meal_type} · {fmtDate(o.meal_date)} at {o.meal_time}</p>
        <p className="text-sm text-muted-foreground">{o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")}</p>
        <p className="text-xs text-muted-foreground">Booking {o.booking_no}</p>
      </div>
      <div className="flex items-center gap-3">
        <StatusPill status={o.status} />
        <span className="font-semibold tabular-nums">{inr(o.total)}</span>
        {o.status === "placed" && <Button size="sm" variant="ghost" onClick={cancel} data-testid={`cancel-food-${o.id}`}>Cancel</Button>}
      </div>
    </div>
  );
};

export const PasswordForm = () => {
  const [f, setF] = useState({ current_password: "", new_password: "" });
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/auth/change-password", f);
      toast.success("Password changed");
      setF({ current_password: "", new_password: "" });
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <form onSubmit={submit} className="max-w-sm space-y-4" data-testid="change-password-form">
      <div className="space-y-1.5"><Label htmlFor="cp">Current password</Label><Input id="cp" type="password" required value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} data-testid="current-password-input" /></div>
      <div className="space-y-1.5"><Label htmlFor="np">New password</Label><Input id="np" type="password" required minLength={6} value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} data-testid="new-password-input" /></div>
      <Button type="submit" data-testid="change-password-btn">Change password</Button>
    </form>
  );
};

export default function Account() {
  const { user } = useApp();
  const [params] = useSearchParams();
  const [bookings, setBookings] = useState([]);
  const [orders, setOrders] = useState([]);
  const load = () => {
    api.get("/bookings/mine").then((r) => setBookings(r.data));
    api.get("/food-orders/mine").then((r) => setOrders(r.data));
  };
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-5 py-12 lg:px-8" data-testid="account-page">
      <Seo title="My bookings" />
      <h1 className="font-display text-4xl font-semibold tracking-tight">Hello, {user?.name}</h1>
      <Tabs defaultValue={params.get("tab") || "bookings"} className="mt-8">
        <TabsList>
          <TabsTrigger value="bookings" data-testid="tab-bookings">Bookings</TabsTrigger>
          <TabsTrigger value="food" data-testid="tab-food">Food orders</TabsTrigger>
          <TabsTrigger value="profile" data-testid="tab-profile">Profile</TabsTrigger>
        </TabsList>
        <TabsContent value="bookings" className="mt-6 space-y-4">
          {!bookings.length && <div className="rounded-lg border border-dashed border-border p-8 text-center"><p className="text-muted-foreground">No bookings yet.</p><Button className="mt-4" asChild data-testid="empty-book-room-btn"><Link to="/rooms">Find a room</Link></Button></div>}
          {bookings.map((b) => <BookingRow key={b.id} b={b} reload={load} />)}
        </TabsContent>
        <TabsContent value="food" className="mt-6 space-y-3">
          <Button asChild data-testid="account-order-food-btn"><Link to="/order-food">Order food</Link></Button>
          {!orders.length && <p className="text-muted-foreground">No food orders yet.</p>}
          {orders.map((o) => <FoodRow key={o.id} o={o} reload={load} />)}
        </TabsContent>
        <TabsContent value="profile" className="mt-6 space-y-6">
          <div className="text-sm"><p><span className="text-muted-foreground">Username:</span> {user?.username}</p><p><span className="text-muted-foreground">Email:</span> {user?.email}</p><p><span className="text-muted-foreground">Phone:</span> {user?.phone}</p></div>
          <PasswordForm />
        </TabsContent>
      </Tabs>
    </div>
  );
}
