import { Recycle } from "lucide-react";

import { cn } from "./ui/utils";

/** GTC logo: recycle mark in a brand tile plus the wordmark. */
export function BrandMark({ size = "md", showText = true, className }) {
  return (
    <span className={cn("gt-brand", `gt-brand--${size}`, className)}>
      <span className="gt-brand__tile" aria-hidden="true">
        <Recycle />
      </span>
      {showText ? (
        <span className="gt-brand__text">
          GT<span>C</span>
        </span>
      ) : null}
    </span>
  );
}

export default BrandMark;
