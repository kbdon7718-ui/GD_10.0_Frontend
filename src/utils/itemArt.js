/*
 * Small picture for a scrap item (Google Noto Emoji, CC BY 4.0), used as the
 * "profile picture" of an order post and for orders that have no photos.
 * Files live in /public/items. The first matching rule wins, so specific
 * names come before general ones.
 */
const RULES = [
  [/news/i, "1f4f0"],
  [/office|paper/i, "1f4c4"],
  [/book/i, "1f4da"],
  [/cardboard|carton/i, "1f4e6"],
  [/cloth/i, "1f455"],
  [/glass/i, "1f37e"],
  [/\bcan\b/i, "1f96b"],
  [/cooler/i, "1f32c_fe0f"],
  [/plastic appliance/i, "1f964"],
  [/plastic/i, "1f9f4"],
  [/\bac\b/i, "2744_fe0f"],
  [/fridge/i, "1f976"],
  [/washing/i, "1fae7"],
  [/microwave/i, "1f525"],
  [/geyser/i, "2668_fe0f"],
  [/gym/i, "1f4aa"],
  [/battery/i, "1f50b"],
  [/\bups\b/i, "1faab"],
  [/metal appliance/i, "1f529"],
  [/laptop/i, "1f4bb"],
  [/cpu/i, "1f5a5_fe0f"],
  [/printer|scanner/i, "1f5a8_fe0f"],
  [/monitor/i, "1f5a5_fe0f"],
  [/\btv\b/i, "1f4fa"],
  [/tablet/i, "1f4f1"],
  [/scoot/i, "1f6f5"],
  [/bike|motorcycle/i, "1f3cd_fe0f"],
  [/\bcar\b/i, "1f697"],
  [/iron/i, "26d3_fe0f"],
  [/steel/i, "2699_fe0f"],
  [/alumin/i, "1f6e0_fe0f"],
  [/brass/i, "1f3ba"],
  [/copper/i, "1f50c"],
];

const FALLBACK = "267b_fe0f";

/** Image address for an item name such as "Split / Window AC (1.5 Ton)". */
export function itemArtUrl(name) {
  const code = RULES.find(([re]) => re.test(String(name || "")))?.[1] || FALLBACK;
  return `/items/${code}.webp`;
}
