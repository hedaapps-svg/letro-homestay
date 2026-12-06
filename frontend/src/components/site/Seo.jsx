import { Helmet } from "react-helmet-async";
import { useLocation } from "react-router-dom";
import { useApp } from "@/context/AppContext";

const abs = (base, p) => (!p ? "" : p.startsWith("http") ? p : `${base}${p.startsWith("/") ? "" : "/api/files/"}${p}`);

export const Seo = ({ title, description, image, jsonLd }) => {
  const { settings } = useApp();
  const { pathname } = useLocation();
  if (!settings) return null;
  const base = (settings.site_url || "").replace(/\/$/, "");
  const fullTitle = title ? `${title} | ${settings.name}` : settings.seo_title;
  const desc = description || settings.seo_description;
  const img = abs(base, image || settings.og_image);
  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={desc} />
      <meta name="keywords" content={settings.seo_keywords} />
      <link rel="canonical" href={`${base}${pathname}`} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={settings.name} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={desc} />
      <meta property="og:url" content={`${base}${pathname}`} />
      {img && <meta property="og:image" content={img} />}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={desc} />
      {img && <meta name="twitter:image" content={img} />}
      {settings.google_site_verification && <meta name="google-site-verification" content={settings.google_site_verification} />}
      {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
    </Helmet>
  );
};

export const lodgingJsonLd = (s, rooms = []) => ({
  "@context": "https://schema.org",
  "@type": "LodgingBusiness",
  name: s.name,
  description: s.seo_description,
  url: s.site_url,
  image: abs((s.site_url || "").replace(/\/$/, ""), s.hero_image),
  telephone: s.phone,
  email: s.email,
  address: { "@type": "PostalAddress", streetAddress: s.address, addressLocality: "Sangti", addressRegion: "Arunachal Pradesh", postalCode: "790101", addressCountry: "IN" },
  ...(s.latitude && s.longitude ? { geo: { "@type": "GeoCoordinates", latitude: s.latitude, longitude: s.longitude } } : {}),
  hasMap: s.map_link,
  checkinTime: s.check_in_time,
  checkoutTime: s.check_out_time,
  priceRange: rooms.length ? `₹${Math.min(...rooms.map((r) => r.price_per_night))} - ₹${Math.max(...rooms.map((r) => r.price_per_night))}` : undefined,
});
