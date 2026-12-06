import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Leaf } from "lucide-react";
import { api, imgUrl, inr } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Seo } from "@/components/site/Seo";
import { Button } from "@/components/ui/button";

const CAT_ORDER = ["Breakfast", "Lunch", "Dinner", "Snacks", "Beverages"];
export const groupMenu = (items) => {
  const g = items.reduce((acc, m) => ({ ...acc, [m.category]: [...(acc[m.category] || []), m] }), {});
  const rank = (c) => (CAT_ORDER.indexOf(c) === -1 ? 99 : CAT_ORDER.indexOf(c));
  return Object.fromEntries(Object.entries(g).sort(([a], [b]) => rank(a) - rank(b)));
};

export const VegMark = ({ veg }) => (
  <span title={veg ? "Vegetarian" : "Non-vegetarian"} className={`inline-grid h-4 w-4 place-items-center rounded-sm border ${veg ? "border-green-700" : "border-red-700"}`}>
    <span className={`h-2 w-2 rounded-full ${veg ? "bg-green-700" : "bg-red-700"}`} />
  </span>
);

export default function MenuPage() {
  const { settings: s } = useApp();
  const [items, setItems] = useState([]);
  useEffect(() => {
    api.get("/menu").then((r) => setItems(r.data));
  }, []);
  const groups = groupMenu(items);

  return (
    <div className="mx-auto max-w-5xl px-5 py-14 lg:px-8" data-testid="menu-page">
      <Seo title="Farm Food Menu" description="Home-cooked farm meals at Letro Farmstay: thukpa, momos, thalis and butter tea. Pre-order lunch or dinner during your stay." />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">{s?.menu_title}</h1>
          <p className="mt-3 max-w-xl text-base text-muted-foreground md:text-lg">{s?.menu_intro}</p>
        </div>
        <Button asChild data-testid="menu-order-btn"><Link to="/order-food"><Leaf className="mr-1.5 h-4 w-4" />Order to my room</Link></Button>
      </div>
      <div className="mt-12 space-y-12">
        {Object.entries(groups).map(([cat, list]) => (
          <section key={cat} data-testid={`menu-category-${cat.toLowerCase()}`}>
            <h2 className="font-display text-2xl font-semibold">{cat}</h2>
            <ul className="mt-4 divide-y divide-border border-y border-border">
              {list.map((m) => (
                <li key={m.id} className="flex items-center gap-4 py-4" data-testid={`menu-item-${m.id}`}>
                  {m.image && <img src={imgUrl(m.image)} alt={m.name} loading="lazy" className="h-16 w-16 shrink-0 rounded-md object-cover" />}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-medium"><VegMark veg={m.veg} />{m.name}</p>
                    {m.description && <p className="mt-0.5 text-sm text-muted-foreground">{m.description}</p>}
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">{inr(m.price)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
