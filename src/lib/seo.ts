export const SITE_URL = "https://escrowzuno.co.ke";

/** The pages we want on Google. The sitemap and the canonical links both use this list. */
export const PUBLIC_PAGES: { path: string; priority: string }[] = [
  { path: "/", priority: "1.0" },
  { path: "/how-it-works", priority: "0.9" },
  { path: "/pricing", priority: "0.9" },
  { path: "/security", priority: "0.8" },
  { path: "/for-buyers", priority: "0.8" },
  { path: "/for-sellers", priority: "0.8" },
  { path: "/about", priority: "0.7" },
  { path: "/developers", priority: "0.7" },
  { path: "/help", priority: "0.6" },
];

/** The one true address of a public page, or undefined for pages that don't belong on Google. */
export function canonicalUrl(pathname: string): string | undefined {
  const path = pathname.replace(/\/+$/, "") || "/";
  return PUBLIC_PAGES.some((p) => p.path === path) ? SITE_URL + path : undefined;
}

/** Tells Google that "Zuno Escrow" is a company and that this is its website. */
export const siteFacts = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Zuno Escrow",
      alternateName: ["ZUNO Escrow", "ZUNO", "Escrow Zuno"],
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icons/icon-512.png`,
      description:
        "Escrow service in Kenya that holds a buyer's M-Pesa payment until the order arrives.",
      areaServed: { "@type": "Country", name: "Kenya" },
      sameAs: [
        "https://www.instagram.com/zuno.ke/",
        "https://www.tiktok.com/@zuno.ke",
        "https://x.com/EscrowZuno",
        "https://www.facebook.com/share/1962FHVpz7/",
      ],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Zuno Escrow",
      alternateName: ["ZUNO Escrow", "ZUNO"],
      url: `${SITE_URL}/`,
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
});
