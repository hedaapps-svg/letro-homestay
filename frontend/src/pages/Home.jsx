import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, MapPin, Phone, CalendarCheck, QrCode, FileCheck2 } from "lucide-react";
import { api, imgUrl, inr, todayISO, addDays } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Seo, lodgingJsonLd } from "@/components/site/Seo";
import { RoomCard, TourCard, SectionHead } from "@/components/site/Cards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const fade = { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true }, transition: { duration: 0.5 } };

const Hero = ({ s }) => {
  const navigate = useNavigate();
  const [ci, setCi] = useState(addDays(todayISO(), 1));
  const [co, setCo] = useState(addDays(todayISO(), 3));
  return (
    <section className="relative min-h-[88vh] overflow-hidden" data-testid="hero-section">
      <img src={imgUrl(s.hero_image)} alt={`${s.name} in the Sangti Valley`} className="absolute inset-0 h-full w-full object-cover" fetchpriority="high" />
      <div className="absolute inset-0 bg-[#0e3428]/55" />
      <div className="relative mx-auto flex min-h-[88vh] max-w-7xl flex-col justify-end px-5 pb-16 pt-32 lg:px-8">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="max-w-3xl text-white">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/30 px-3 py-1 text-sm"><MapPin className="h-3.5 w-3.5" />Sangti Valley, Arunachal Pradesh</p>
          <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-7xl">{s.name}</h1>
          <p className="mt-5 max-w-xl text-base text-white/85 md:text-lg">{s.tagline}</p>
        </motion.div>
        <motion.form initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.2 }}
          onSubmit={(e) => { e.preventDefault(); navigate(`/rooms?ci=${ci}&co=${co}`); }}
          className="mt-10 grid max-w-3xl gap-3 rounded-lg bg-white p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" data-testid="hero-search-form">
          <div className="space-y-1.5"><Label htmlFor="hci">Check-in</Label><Input id="hci" type="date" min={todayISO()} value={ci} onChange={(e) => setCi(e.target.value)} data-testid="hero-checkin-input" /></div>
          <div className="space-y-1.5"><Label htmlFor="hco">Check-out</Label><Input id="hco" type="date" min={addDays(ci, 1)} value={co} onChange={(e) => setCo(e.target.value)} data-testid="hero-checkout-input" /></div>
          <Button type="submit" className="h-10" data-testid="hero-check-availability-btn">Check availability<ArrowRight className="ml-1.5 h-4 w-4" /></Button>
        </motion.form>
      </div>
    </section>
  );
};

const STEPS = [
  { icon: CalendarCheck, title: "Pick your dates", text: "Choose a room or trek and see live availability." },
  { icon: QrCode, title: "Pay by UPI or bank", text: "Scan our UPI QR or transfer to our bank account." },
  { icon: FileCheck2, title: "Upload & get confirmed", text: "Send the screenshot and reference number. We confirm and you get your invoice." },
];

export default function Home() {
  const { settings: s } = useApp();
  const [rooms, setRooms] = useState([]);
  const [tours, setTours] = useState([]);
  const [menu, setMenu] = useState([]);

  useEffect(() => {
    api.get("/rooms").then((r) => setRooms(r.data));
    api.get("/tours").then((r) => setTours(r.data));
    api.get("/menu").then((r) => setMenu(r.data));
  }, []);

  if (!s) return <div className="h-screen" />;
  return (
    <>
      <Seo jsonLd={lodgingJsonLd(s, rooms)} />
      <Hero s={s} />

      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-24 lg:grid-cols-[1.1fr_1fr] lg:px-8" data-testid="about-section">
        <motion.div {...fade}>
          <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Stay on a working Himalayan farm</h2>
          <p className="mt-5 whitespace-pre-line text-base leading-relaxed text-muted-foreground md:text-lg">{s.about}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild data-testid="about-book-btn"><Link to="/rooms">Book your stay</Link></Button>
            <Button variant="outline" asChild data-testid="about-treks-btn"><Link to="/tours">Explore treks</Link></Button>
          </div>
        </motion.div>
        <motion.div {...fade} className="grid grid-cols-2 gap-3">
          <img src="/images/farm1.jpg" alt="Farm houses in the valley" loading="lazy" className="aspect-[3/4] w-full rounded-lg object-cover" />
          <img src="/images/farm2.jpg" alt="Traditional wooden house" loading="lazy" className="mt-10 aspect-[3/4] w-full rounded-lg object-cover" />
        </motion.div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 lg:px-8" data-testid="rooms-preview-section">
        <SectionHead title="Rooms" sub="Simple, warm rooms with valley and river views." action={<Button variant="outline" asChild data-testid="all-rooms-btn"><Link to="/rooms">All rooms</Link></Button>} />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{rooms.slice(0, 3).map((r) => <motion.div key={r.id} {...fade}><RoomCard room={r} /></motion.div>)}</div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8" data-testid="tours-preview-section">
        <SectionHead title="Treks & tours" sub="Guided walks and treks starting from our doorstep." action={<Button variant="outline" asChild data-testid="all-tours-btn"><Link to="/tours">All treks</Link></Button>} />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{tours.slice(0, 3).map((t) => <motion.div key={t.id} {...fade}><TourCard tour={t} /></motion.div>)}</div>
      </section>

      <section className="bg-secondary py-20" data-testid="food-preview-section">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-2 lg:px-8">
          <img src="/images/food1.jpg" alt="Farm-cooked thukpa and momos" loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Farm food, added to your room bill</h2>
            <p className="mt-4 text-base text-muted-foreground md:text-lg">Pre-order breakfast, lunch or dinner for a time that suits you. It goes straight onto your stay invoice.</p>
            <ul className="mt-6 divide-y divide-border border-y border-border">
              {menu.slice(0, 5).map((m) => (
                <li key={m.id} className="flex items-center justify-between py-3 text-sm"><span>{m.name}</span><span className="tabular-nums font-medium">{inr(m.price)}</span></li>
              ))}
            </ul>
            <Button className="mt-6" asChild data-testid="see-menu-btn"><Link to="/menu">See full menu</Link></Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-24 lg:px-8" data-testid="how-to-book-section">
        <SectionHead title="How booking works" />
        <div className="grid gap-6 md:grid-cols-3">
          {STEPS.map((st) => (
            <motion.div key={st.title} {...fade} className="rounded-lg border border-border bg-white p-6">
              <st.icon className="h-6 w-6 text-primary" />
              <h3 className="mt-4 text-lg font-semibold">{st.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{st.text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section id="location" className="mx-auto grid max-w-7xl gap-8 px-5 lg:grid-cols-[1fr_1.4fr] lg:px-8" data-testid="location-section">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Find us</h2>
          <p className="mt-4 flex gap-2 text-base"><MapPin className="mt-1 h-4 w-4 shrink-0 text-primary" />{s.address}</p>
          <p className="mt-3 flex gap-2 text-base"><Phone className="mt-1 h-4 w-4 shrink-0 text-primary" /><a href={`tel:${s.phone}`}>{s.phone}</a></p>
          <p className="mt-3 text-sm text-muted-foreground">Check-in from {s.check_in_time} · Check-out by {s.check_out_time}</p>
          <Button className="mt-6" variant="outline" asChild data-testid="directions-btn"><a href={s.map_link} target="_blank" rel="noreferrer">Get directions</a></Button>
        </div>
        <iframe title="Map to the farmstay" src={s.map_embed} loading="lazy" className="h-80 w-full rounded-lg border border-border lg:h-96" referrerPolicy="no-referrer-when-downgrade" data-testid="location-map" />
      </section>
    </>
  );
}
