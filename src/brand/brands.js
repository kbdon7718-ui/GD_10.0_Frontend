/*
 * Brands.
 *
 * ScrapCo is the platform: customers sell scrap, vendors buy it. A vendor who is
 * not tied to any godown is an independent ScrapCo partner and always sees the
 * ScrapCo brand. A godown (a bigger buyer such as GTC, Gupta Trading Company) has
 * its own ERP for owners and managers and its own brand there.
 *
 * Later, a vendor who connects to a godown will see that godown's brand instead
 * of ScrapCo. Add the godown here and pick it in `brandFor`.
 */
export const BRANDS = {
  scrapco: {
    key: "scrapco",
    name: "ScrapCo",
    logo: "/brand/scrapco-mark.png",
    title: "ScrapCo Partner",
    description: "Pickup requests, orders and payments for ScrapCo partners.",
    themeColor: "#15803d",
    tagline: null,
  },
  gtc: {
    key: "gtc",
    name: "GTC",
    logo: "/brand/gtc-mark.webp",
    title: "GTC | Scrap Business Management",
    description: "GTC (Gupta Trading Company): stock, payments, labour and pickup requests.",
    themeColor: "#4338ca",
    tagline: "Powered by ScrapCo",
  },
};

/** Which brand a signed-in role sees. Signed-out visitors, vendors, applicants and admins see ScrapCo. */
export function brandFor(role) {
  return role === "owner" || role === "manager" ? BRANDS.gtc : BRANDS.scrapco;
}
