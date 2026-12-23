import * as React from "react";
import { Loader2 } from "lucide-react";

import { cn } from "./utils";
import { Skeleton } from "./skeleton";

/**
 * LoadingState — shared presentational component for the "loading" data state.
 *
 * Two variants (design "State conventions", Req 3.3):
 *  - "skeleton" (default): renders a set of placeholder skeleton rows, matching
 *    the eventual content shape while data is in flight.
 *  - "spinner": renders a centered animated spinner with an accessible label.
 *
 * Accessibility: the wrapper carries role="status" + aria-live="polite" so screen
 * readers announce the pending state. A visually-hidden label describes it.
 *
 * @param {object} props
 * @param {"skeleton"|"spinner"} [props.variant="skeleton"]
 * @param {number} [props.rows=3] - Number of skeleton rows (skeleton variant).
 * @param {string} [props.label="Loading"] - Accessible status label.
 * @param {string} [props.className]
 */
function LoadingState({
  variant = "skeleton",
  rows = 3,
  label = "Loading",
  className,
  ...props
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-slot="loading-state"
      className={cn("w-full", className)}
      {...props}
    >
      <span className="sr-only">{label}</span>

      {variant === "spinner" ? (
        <div
          className="flex items-center justify-center gap-2 py-8 text-muted-foreground"
          aria-hidden="true"
        >
          <Loader2 className="size-5 animate-spin" />
          <span className="text-sm">{label}…</span>
        </div>
      ) : (
        <div className="space-y-3" aria-hidden="true">
          {Array.from({ length: Math.max(1, rows) }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export { LoadingState };
