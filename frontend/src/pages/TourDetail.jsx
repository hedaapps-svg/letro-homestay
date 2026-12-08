import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Check, Clock, Mountain, Users } from "lucide-react";
import { api, inr, fmtDate, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Seo } from "@/components/site/Seo";
import { Gallery } from "@/components/site/Cards";
import { TermsAgree } from "@/pages/Terms";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

const TourBooking = ({ tour }) => {
  const { user } = useApp();
  const navigate = useNavigate();
  const dates = Object.entries(tour.date_seats || {});
  const [date, setDate] = useState(dates.find(([, s]) => s > 0)?.[0] || "");
  const [guests, setGuests] = useState(1);
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);

  const book = async () => {
    if (!user) return navigate(`/login?next=/tours/${tour.slug}`);
    setBusy(true);
    try {
      const { data } = await api.post("/bookings", { type: "tour", tour_id: tour.id, tour_date: date, guests, accept_terms: agree });
      toast.success("Booking created. Complete the payment to confirm.");
      navigate(`/pay/${data.id}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 rounded-lg border border-border bg-white p-5 lg:sticky lg:top-24" data-testid="tour-booking-box">
      <h2 className="text-lg font-semibold">Choose a date</h2>
      {!dates.length && <p className="text-sm text-muted-foreground" data-testid="tour-no-dates">No upcoming dates yet. Contact us to arrange a private trip.</p>}
      <div className="grid grid-cols-2 gap-2">
        {dates.map(([d, seats]) => (
          <button key={d} type="button" disabled={!seats} onClick={() => setDate(d)} data-testid={`tour-date-${d}`}
            className={`rounded-md border px-3 py-2 text-left text-sm transition-colors disabled:opacity-40 ${date === d ? "border-primary bg-[#e8f2ed]" : "border-border hover:bg-secondary"}`}>
            <span className="block font-medium tabular-nums">{fmtDate(d)}</span>
            <span className="text-xs text-muted-foreground">{seats ? `${seats} seats left` : "Full"}</span>
          </button>
        ))}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="persons">People</Label>
        <Input id="persons" type="number" min={1} max={tour.max_group} value={guests} onChange={(e) => setGuests(Number(e.target.value))} data-testid="tour-guests-input" />
      </div>
      <div className="flex items-center justify-between border-t border-border pt-4">
        <span className="text-sm text-muted-foreground">{inr(tour.price_per_person)} × {guests}</span>
        <span className="text-xl font-semibold tabular-nums" data-testid="tour-total">{inr(tour.price_per_person * guests)}</span>
      </div>
      <TermsAgree checked={agree} onChange={setAgree} />
      <Button className="h-11 w-full" disabled={!date || guests < 1 || busy || (user && !agree)} onClick={book} data-testid="tour-book-btn">{busy ? "Booking..." : user ? "Book & pay" : "Sign in to book"}</Button>
    </div>
  );
};

export default function TourDetail() {
  const { slug } = useParams();
  const [tour, setTour] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    api.get(`/tours/${slug}`).then((r) => setTour(r.data)).catch(() => setMissing(true));
  }, [slug]);

  if (missing) return <p className="px-5 py-20 text-center" data-testid="tour-not-found">Tour not found.</p>;
  if (!tour) return <div className="h-screen" />;
  return (
    <div className="mx-auto max-w-7xl px-5 py-10 lg:px-8" data-testid="tour-detail-page">
      <Seo title={`${tour.name} - ${inr(tour.price_per_person)}/person`} description={tour.description.slice(0, 155)} image={tour.images?.[0]}
        jsonLd={{ "@context": "https://schema.org", "@type": "TouristTrip", name: tour.name, description: tour.description,
          offers: { "@type": "Offer", price: tour.price_per_person, priceCurrency: "INR" } }} />
      <Gallery images={tour.images} alt={tour.name} />
      <div className="mt-10 grid gap-10 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl" data-testid="tour-name">{tour.name}</h1>
          <p className="mt-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />{tour.duration}</span>
            <span className="flex items-center gap-1.5"><Mountain className="h-4 w-4" />{tour.difficulty}</span>
            <span className="flex items-center gap-1.5"><Users className="h-4 w-4" />Max {tour.max_group} people</span>
          </p>
          <p className="mt-4 text-2xl font-semibold tabular-nums text-primary" data-testid="tour-price">{inr(tour.price_per_person)} <span className="text-base font-normal text-muted-foreground">/ person</span></p>
          <p className="mt-6 whitespace-pre-line text-base leading-relaxed text-foreground/85">{tour.description}</p>
          {tour.itinerary && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold">Itinerary</h2>
              <ol className="mt-3 space-y-3 border-l-2 border-primary/20 pl-5">
                {tour.itinerary.split("\n").filter(Boolean).map((l, i) => <li key={i} className="text-sm leading-relaxed">{l}</li>)}
              </ol>
            </div>
          )}
          {tour.inclusions?.length > 0 && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold">Included</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">{tour.inclusions.map((a) => <li key={a} className="flex items-center gap-2 text-sm"><Check className="h-4 w-4 text-primary" />{a}</li>)}</ul>
            </div>
          )}
        </div>
        <TourBooking tour={tour} />
      </div>
    </div>
  );
}
