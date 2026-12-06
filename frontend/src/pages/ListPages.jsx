import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Seo } from "@/components/site/Seo";
import { RoomCard, TourCard, SectionHead } from "@/components/site/Cards";

const ListPage = ({ kind }) => {
  const { settings: s } = useApp();
  const [items, setItems] = useState(null);
  useEffect(() => {
    api.get(`/${kind}`).then((r) => setItems(r.data));
  }, [kind]);
  const isRooms = kind === "rooms";
  return (
    <div className="mx-auto max-w-7xl px-5 py-14 lg:px-8" data-testid={`${kind}-page`}>
      <Seo title={isRooms ? "Rooms & Rates" : "Treks & Tour Packages"}
        description={isRooms ? "Farm rooms with river and valley views in Sangti, Arunachal Pradesh. See prices and live availability, and book online." : "Guided treks and tours in Sangti Valley and Dirang. See dates, prices and book online."} />
      <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">{isRooms ? s?.rooms_title : s?.tours_title}</h1>
      <div className="mt-3 mb-10"><SectionHead sub={isRooms ? s?.rooms_sub : s?.tours_sub} /></div>
      {items && !items.length && <p className="text-muted-foreground" data-testid="empty-list">Nothing listed yet. Please check back soon.</p>}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {(items || []).map((it) => (isRooms ? <RoomCard key={it.id} room={it} /> : <TourCard key={it.id} tour={it} />))}
      </div>
    </div>
  );
};

export const RoomsPage = () => <ListPage kind="rooms" />;
export const ToursPage = () => <ListPage kind="tours" />;
