import React from "react";

import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";
import { useBrand } from "../brand/BrandContext";
import { cn } from "./ui/utils";

/** Shared token-based header used by every role shell. */
export function AppHeader({ children, className }) {
  const brand = useBrand();
  return (
    <header
      className={cn(
        "app-header gt-header sticky top-0 z-40 border-b border-border bg-card text-card-foreground",
        className
      )}
    >
      <div className="app-header__inner">
        <div className="app-header__brand">
          <BrandMark size="sm" />
          {brand.tagline ? <p className="app-header__tagline gt-header__tagline">{brand.tagline}</p> : null}
        </div>
        <div className="app-header__actions">
          <ThemeToggle />
          {children}
        </div>
      </div>
    </header>
  );
}

export default AppHeader;
