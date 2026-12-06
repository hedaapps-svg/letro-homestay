import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Check, Users, BedDouble } from "lucide-react";
import { api, imgUrl, inr, fmtDate, nightsBetween, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Seo } from "@/components/site/Seo";
import { Gallery } from "@/components/site/Cards";
import { AvailabilityCalendar } from "@/components/site/AvailabilityCalendar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const BookingBox = ({ room }) => {
  const { user } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [range, setRange] = useState({ checkIn: params.get("ci"), checkOut: params.get("co") });
  const [guests, setGuests] = useState(1);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState(null);
  const nights = range.checkIn && range.checkOut ? nightsBetween(range.checkIn, range.checkOut) : 0;

  useEffect(() => {
    if (!nights) {
      setQuote(null);
      return;
    }
    api.get(`/rooms/${room.id}/quote`, { params: { check_in: range.checkIn, check_out: range.checkOut } }).then((r) => setQuote(r.data)).catch(() => setQuote(null));
  }, [room.id, range.checkIn, range.checkOut, nights]);

  const book = async () => {
    if (!user) return navigate(`/login?next=/rooms/${room.slug}`);
    setBusy(true);
    try {
      const { data } = await api.post("/bookings", { type: "room", room_id: room.id, check_in: range.checkIn, check_out: range.checkOut, guests, notes });
      toast.success("Booking created. Complete the payment to confirm.");
      navigate(`/pay/${data.id}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 lg:sticky lg:top-24" data-testid="room-booking-box">
      <AvailabilityCalendar roomId={room.id} checkIn={range.checkIn} checkOut={range.checkOut} onSelect={setRange} />
      <div className="space-y-4 rounded-lg border border-border bg-white p-5">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><p className="text-xs text-muted-foreground">Check-in</p><p className="font-medium" data-testid="selected-checkin">{fmtDate(range.checkIn)}</p></div>
          <div><p className="text-xs text-muted-foreground">Check-out</p><p className="font-medium" data-testid="selected-checkout">{fmtDate(range.checkOut)}</p></div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="guests">Guests</Label>
          <Input id="guests" type="number" min={1} max={room.capacity} value={guests} onChange={(e) => setGuests(Number(e.target.value))} data-testid="room-guests-input" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="notes">Note for the host (optional)</Label>
          <Textarea id="notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} data-testid="room-notes-input" />
        </div>
        {quote && quote.lines.length > 0 && (
          <ul className="space-y-1 text-sm" data-testid="room-price-lines">
            {quote.lines.map((l) => <li key={l.label + l.rate} className="flex justify-between gap-3"><span className="text-muted-foreground">{l.label}: {inr(l.rate)} × {l.nights}</span><span className="tabular-nums">{inr(l.rate * l.nights)}</span></li>)}
          </ul>
        )}
        <div className="flex items-center justify-between border-t border-border pt-4">
          <span className="text-sm text-muted-foreground">{nights ? `${nights} night${nights > 1 ? "s" : ""}` : "Select dates on the calendar"}</span>
          <span className="text-xl font-semibold tabular-nums" data-testid="room-total">{inr(quote ? quote.total : 0)}</span>
        </div>
        <Button className="h-11 w-full" disabled={!nights || busy} onClick={book} data-testid="room-book-btn">
          {busy ? "Booking..." : user ? "Book & pay" : "Sign in to book"}
        </Button>
      </div>
    </div>
  );
};

export default function RoomDetail() {
  const { slug } = useParams();
  const [room, setRoom] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    api.get(`/rooms/${slug}`).then((r) => setRoom(r.data)).catch(() => setMissing(true));
  }, [slug]);

  if (missing) return <p className="px-5 py-20 text-center" data-testid="room-not-found">Room not found.</p>;
  if (!room) return <div className="h-screen" />;
  return (
    <div className="mx-auto max-w-7xl px-5 py-10 lg:px-8" data-testid="room-detail-page">
      <Seo title={`${room.name} - from ${inr(room.price_per_night)}/night`} description={room.description.slice(0, 155)} image={room.images?.[0]}
        jsonLd={{ "@context": "https://schema.org", "@type": "HotelRoom", name: room.name, description: room.description, occupancy: { "@type": "QuantitativeValue", maxValue: room.capacity },
          offers: { "@type": "Offer", price: room.price_per_night, priceCurrency: "INR" } }} />
      <Gallery images={room.images} alt={room.name} />
      <div className="mt-10 grid gap-10 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl" data-testid="room-name">{room.name}</h1>
          <p className="mt-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5"><Users className="h-4 w-4" />Up to {room.capacity} guests</span>
            {room.bed_type && <span className="flex items-center gap-1.5"><BedDouble className="h-4 w-4" />{room.bed_type}</span>}
          </p>
          <p className="mt-4 text-2xl font-semibold tabular-nums text-primary" data-testid="room-price">{inr(room.price_per_night)} <span className="text-base font-normal text-muted-foreground">/ night</span></p>
          {room.weekend_price > 0 && <p className="mt-1 text-sm text-muted-foreground" data-testid="room-weekend-price">Weekend nights {inr(room.weekend_price)}. Festival dates may cost more; the calendar shows each night's price.</p>}
          <p className="mt-6 whitespace-pre-line text-base leading-relaxed text-foreground/85">{room.description}</p>
          {room.amenities?.length > 0 && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold">What's included</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {room.amenities.map((a) => <li key={a} className="flex items-center gap-2 text-sm"><Check className="h-4 w-4 text-primary" />{a}</li>)}
              </ul>
            </div>
          )}
          {room.images?.length > 3 && (
            <div className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {room.images.slice(3).map((p) => <img key={p} src={imgUrl(p)} alt={room.name} loading="lazy" className="aspect-square rounded-lg object-cover" />)}
            </div>
          )}
        </div>
        <BookingBox room={room} />
      </div>
    </div>
  );
}
