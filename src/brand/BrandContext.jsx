import { createContext, useContext, useEffect, useMemo } from "react";

import { useAuth } from "../utils/authContext";
import { BRANDS, brandFor } from "./brands";

// Screens outside the sign-in (error and loading screens) fall back to ScrapCo.
const BrandContext = createContext(BRANDS.scrapco);

export function useBrand() {
  return useContext(BrandContext);
}

function setMeta(name, content) {
  let tag = document.head.querySelector(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute("name", name);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

/** Chooses the brand from who is signed in and applies it to the page (theme, title, browser colour). */
export function BrandBridge({ children }) {
  const { role, session } = useAuth();
  const brand = useMemo(() => brandFor(session ? role : null), [role, session]);

  useEffect(() => {
    document.documentElement.dataset.brand = brand.key;
    document.title = brand.title;
    setMeta("theme-color", brand.themeColor);
    setMeta("description", brand.description);
  }, [brand]);

  return <BrandContext.Provider value={brand}>{children}</BrandContext.Provider>;
}
