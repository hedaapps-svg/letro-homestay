import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Images, X } from "lucide-react";
import { imgUrl } from "@/lib/api";

const Lightbox = ({ list, index, setIndex, alt }) => {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") setIndex(null);
      if (e.key === "ArrowRight") setIndex((i) => (i + 1) % list.length);
      if (e.key === "ArrowLeft") setIndex((i) => (i - 1 + list.length) % list.length);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [list.length, setIndex]);
  return (
  <div className="fixed inset-0 z-50 flex flex-col bg-black/95" data-testid="gallery-lightbox" role="dialog" aria-label="Photo viewer">
    <div className="flex items-center justify-between p-4 text-white">
      <span className="text-sm tabular-nums" data-testid="gallery-lightbox-counter">{index + 1} / {list.length}</span>
      <button aria-label="Close photos" onClick={() => setIndex(null)} data-testid="gallery-lightbox-close" className="rounded-full p-2 hover:bg-white/10"><X className="h-6 w-6" /></button>
    </div>
    <div className="relative flex flex-1 items-center justify-center px-2 pb-4">
      <img src={imgUrl(list[index])} alt={`${alt} photo ${index + 1}`} className="max-h-full max-w-full object-contain" data-testid="gallery-lightbox-image" />
      {list.length > 1 && (
        <>
          <button aria-label="Previous photo" onClick={() => setIndex((index - 1 + list.length) % list.length)} data-testid="gallery-lightbox-prev" className="absolute left-2 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"><ChevronLeft className="h-6 w-6" /></button>
          <button aria-label="Next photo" onClick={() => setIndex((index + 1) % list.length)} data-testid="gallery-lightbox-next" className="absolute right-2 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"><ChevronRight className="h-6 w-6" /></button>
        </>
      )}
    </div>
    <div className="flex gap-2 overflow-x-auto px-4 pb-4">
      {list.map((p, i) => (
        <button key={p + i} onClick={() => setIndex(i)} className={`h-14 w-20 shrink-0 overflow-hidden rounded ${i === index ? "ring-2 ring-white" : "opacity-60"}`}>
          <img src={imgUrl(p)} alt="" className="h-full w-full object-cover" />
        </button>
      ))}
    </div>
  </div>
  );
};

const GRID = {
  1: { wrap: "", tiles: ["aspect-[21/9]"] },
  2: { wrap: "grid-cols-2", tiles: ["aspect-[4/3]", "aspect-[4/3]"] },
  3: { wrap: "grid-cols-3 grid-rows-2", tiles: ["col-span-2 row-span-2", "", ""] },
  4: { wrap: "grid-cols-4 grid-rows-2", tiles: ["col-span-2 row-span-2", "col-span-2", "", ""] },
  5: { wrap: "grid-cols-4 grid-rows-2", tiles: ["col-span-2 row-span-2", "", "", "", ""] },
};

export const Gallery = ({ images = [], alt }) => {
  const [open, setOpen] = useState(null);
  const list = images.filter(Boolean);
  if (!list.length) return <div className="aspect-[21/9] rounded-lg bg-secondary" data-testid="gallery" />;
  const grid = GRID[Math.min(list.length, 5)];
  const tile = (p, i, cls, prefix) => (
    <button key={p + i} type="button" onClick={() => setOpen(i)} data-testid={`gallery-${prefix}-photo-${i}`} className={`overflow-hidden rounded-lg bg-secondary ${cls}`}>
      <img src={imgUrl(p)} alt={`${alt} photo ${i + 1}`} loading={i ? "lazy" : "eager"} className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.02]" />
    </button>
  );
  return (
    <div className="relative" data-testid="gallery">
      <div className="-mx-5 flex snap-x snap-mandatory gap-2 overflow-x-auto px-5 sm:hidden" data-testid="gallery-mobile-strip">
        {list.map((p, i) => tile(p, i, "aspect-[4/3] w-[85%] shrink-0 snap-center", "mobile"))}
      </div>
      <div className={`hidden gap-2 sm:grid ${grid.wrap} ${list.length > 2 ? "aspect-[2/1]" : ""}`} data-testid="gallery-grid">
        {list.slice(0, 5).map((p, i) => tile(p, i, `${grid.tiles[i]} ${list.length > 2 ? "h-full w-full" : ""}`, "grid"))}
      </div>
      {list.length > 1 && (
        <button type="button" onClick={() => setOpen(0)} data-testid="gallery-show-all-btn"
          className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-md bg-white/95 px-3 py-1.5 text-sm font-medium shadow-sm hover:bg-white sm:bottom-4 sm:right-4">
          <Images className="h-4 w-4" />Show all {list.length} photos
        </button>
      )}
      {open !== null && <Lightbox list={list} index={open} setIndex={setOpen} alt={alt} />}
    </div>
  );
};
