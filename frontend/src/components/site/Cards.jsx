import { Link } from "react-router-dom";
import { Users, Clock, Mountain } from "lucide-react";
import { imgUrl, inr } from "@/lib/api";

export const RoomCard = ({ room }) => (
  <Link to={`/rooms/${room.slug}`} data-testid={`room-card-${room.slug}`} className="group block overflow-hidden rounded-lg border border-border bg-white transition-colors hover:border-primary/40">
    <div className="aspect-[4/3] overflow-hidden bg-secondary">
      {room.images?.[0] && <img src={imgUrl(room.images[0])} alt={room.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
    </div>
    <div className="space-y-2 p-5">
      <h3 className="font-display text-xl font-semibold">{room.name}</h3>
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Users className="h-4 w-4" />Up to {room.capacity} guests · {room.bed_type}</p>
      <p className="pt-1 text-sm"><span className="text-lg font-semibold tabular-nums text-primary">{inr(room.price_per_night)}</span> <span className="text-muted-foreground">/ night</span></p>
    </div>
  </Link>
);

export const TourCard = ({ tour }) => (
  <Link to={`/tours/${tour.slug}`} data-testid={`tour-card-${tour.slug}`} className="group block overflow-hidden rounded-lg border border-border bg-white transition-colors hover:border-primary/40">
    <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
      {tour.images?.[0] && <img src={imgUrl(tour.images[0])} alt={tour.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
      <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-0.5 text-xs font-medium">{tour.category}</span>
    </div>
    <div className="space-y-2 p-5">
      <h3 className="font-display text-xl font-semibold">{tour.name}</h3>
      <p className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="flex items-center gap-1"><Clock className="h-4 w-4" />{tour.duration}</span>
        <span className="flex items-center gap-1"><Mountain className="h-4 w-4" />{tour.difficulty}</span>
      </p>
      <p className="pt-1 text-sm"><span className="text-lg font-semibold tabular-nums text-primary">{inr(tour.price_per_person)}</span> <span className="text-muted-foreground">/ person</span></p>
    </div>
  </Link>
);

export const SectionHead = ({ title, sub, action }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
    <div className="max-w-2xl">
      <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {sub && <p className="mt-2 text-base text-muted-foreground md:text-lg">{sub}</p>}
    </div>
    {action}
  </div>
);

export { Gallery } from "@/components/site/Gallery";
