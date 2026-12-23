import React from "react";
import { MapPin, Package, Scale } from "lucide-react";

import { Button } from "../../ui/button";
import { EmptyState } from "../../ui/empty-state";
import { ErrorState } from "../../ui/error-state";
import { LoadingState } from "../../ui/loading-state";
import { CollectionPagination, usePaginatedItems } from "../../ui/collection-pagination";
import {
  SCRAP_FALLBACK,
  formatDistance,
  formatWeight,
  getDistanceKm,
  getEstimatedQty,
  getScrapLabel,
} from "./pickupFields";

/**
 * Open pickup requests around the vendor. Presentational: PickupMap owns the
 * data so the same list also drives the map markers.
 */
export default function PickupList({
  pickups = [],
  offline = false,
  loading = false,
  error = null,
  scrapNames,
  focusedId = null,
  onRetry,
  onFocus,
}) {
  const { paginatedItems, paginationProps } = usePaginatedItems(pickups);

  if (loading && !pickups.length) return <LoadingState label="Loading nearby requests" />;
  if (error && !pickups.length) return <ErrorState error={error} onRetry={onRetry} retrying={loading} />;

  return (
    <section className="gt-list" aria-label="Nearby pickup requests">
      {offline ? (
        <div className="gt-alert gt-alert--warn" role="status">
          Your location was not updated recently. Distances may be old.
        </div>
      ) : null}

      {pickups.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No open requests nearby"
          message="New requests within 10 km will show here and on the map."
        />
      ) : (
        <ul className="gt-list__items">
          {paginatedItems.map((pickup) => {
            const id = String(pickup.id);
            const scrap = getScrapLabel(pickup, scrapNames) || SCRAP_FALLBACK;
            return (
              <li key={id}>
                <div className="gt-nearby" data-focused={focusedId === id ? "true" : "false"}>
                  <div className="gt-nearby__main">
                    <div className="gt-nearby__title"><Package className="size-4" aria-hidden="true" /> {scrap}</div>
                    <div className="gt-nearby__meta">
                      <span><Scale className="size-3.5" aria-hidden="true" /> {formatWeight(getEstimatedQty(pickup))}</span>
                      <span><MapPin className="size-3.5" aria-hidden="true" /> {formatDistance(getDistanceKm(pickup, null))}</span>
                    </div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => onFocus?.(pickup)}>
                    Show on map
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <CollectionPagination {...paginationProps} label="Nearby pickup requests" />
    </section>
  );
}
