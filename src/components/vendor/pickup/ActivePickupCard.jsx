import React from "react";
import { CheckCircle2, IndianRupee, MapPin, Navigation, Package, Phone, Scale, Truck } from "lucide-react";

import { Button } from "../../ui/button";
import {
  SCRAP_FALLBACK,
  formatDistance,
  formatWeight,
  getAddress,
  getCustomer,
  getDistanceKm,
  getEstimatedQty,
  getScrapLabel,
} from "./pickupFields";
import PhotoStrip, { getPhotos } from "./PhotoStrip";

const STEPS = [
  { key: "assigned", label: "Accepted" },
  { key: "on_the_way", label: "On the way" },
  { key: "completed", label: "Done" },
];

function Stepper({ status }) {
  const current = Math.max(0, STEPS.findIndex((s) => s.key === status));
  return (
    <ol className="gt-steps" aria-label="Pickup progress">
      {STEPS.map((step, index) => {
        const state = index < current ? "done" : index === current ? "current" : "todo";
        return (
          <li key={step.key} className="gt-steps__item" data-state={state} aria-current={state === "current" ? "step" : undefined}>
            <span className="gt-steps__dot" aria-hidden="true">
              {state === "done" ? <CheckCircle2 className="size-3.5" /> : index + 1}
            </span>
            <span className="gt-steps__label">{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * One accepted pickup. The vendor sees the customer's name (or e-mail),
 * scrap type and estimated weight, never internal ids.
 */
export default function ActivePickupCard({
  pickup,
  scrapNames,
  areaLabel,
  vendorLoc,
  status = "assigned",
  online,
  pending,
  selected,
  onSelect,
  onShowOnMap,
  onDirections,
  onStartTrip,
  onComplete,
}) {
  const scrap = getScrapLabel(pickup, scrapNames) || SCRAP_FALLBACK;
  const qty = getEstimatedQty(pickup);
  const customer = getCustomer(pickup);
  const address = getAddress(pickup) || String(areaLabel || "").trim();
  const distance = getDistanceKm(pickup, vendorLoc || null);
  const onTheWay = status === "on_the_way";
  const agreed = Number(pickup?.agreed_amount);

  return (
    <article className="gt-job" data-selected={selected ? "true" : "false"} data-status={status}>
      <button type="button" className="gt-job__head" onClick={onSelect} aria-label={`Select pickup for ${customer.display}`}>
        <span className="gt-avatar gt-avatar--sm" aria-hidden="true">
          {(customer.display || "C").charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 text-left">
          <span className="gt-job__name">{customer.display}</span>
          {customer.name && customer.email ? <span className="gt-job__sub">{customer.email}</span> : null}
        </span>
      </button>

      <Stepper status={status} />

      <dl className="gt-job__facts">
        <div>
          <dt><Package className="size-3.5" aria-hidden="true" /> Scrap</dt>
          <dd>{scrap}</dd>
        </div>
        <div>
          <dt><Scale className="size-3.5" aria-hidden="true" /> Est. weight</dt>
          <dd>{formatWeight(qty)}</dd>
        </div>
        <div>
          <dt><MapPin className="size-3.5" aria-hidden="true" /> {distance != null ? "Distance" : "Area"}</dt>
          <dd>{distance != null ? formatDistance(distance) : address || "On the map"}</dd>
        </div>
      </dl>
      {distance != null && address ? <p className="gt-job__address">{address}</p> : null}
      {pickup?.time_slot ? <p className="gt-job__address">Preferred time: {pickup.time_slot}</p> : null}
      {Number.isFinite(agreed) && agreed > 0 ? (
        <p className="gt-job__price">
          <IndianRupee className="size-3.5" aria-hidden="true" /> Agreed price ₹{Math.round(agreed).toLocaleString("en-IN")}
        </p>
      ) : null}
      <PhotoStrip photos={getPhotos(pickup)} size="sm" />

      <div className="gt-job__actions">
        {onTheWay ? (
          <Button className="gt-btn-lg gt-btn-success" disabled={pending || !online} onClick={onComplete}>
            <CheckCircle2 aria-hidden="true" /> Complete pickup
          </Button>
        ) : (
          <Button className="gt-btn-lg" disabled={pending || !online} onClick={onStartTrip}>
            <Truck aria-hidden="true" /> Start trip
          </Button>
        )}
        <div className="gt-job__row">
          <Button variant="outline" disabled={pending} onClick={onShowOnMap}>
            <MapPin aria-hidden="true" /> On map
          </Button>
          <Button variant="outline" onClick={onDirections}>
            <Navigation aria-hidden="true" /> Directions
          </Button>
          {customer.phone ? (
            <Button variant="outline" asChild>
              <a href={`tel:${customer.phone}`} aria-label={`Call ${customer.display}`}>
                <Phone aria-hidden="true" /> Call
              </a>
            </Button>
          ) : null}
        </div>
        {!onTheWay ? (
          <button type="button" className="gt-link" disabled={pending || !online} onClick={onComplete}>
            Already picked up? Mark complete
          </button>
        ) : null}
      </div>
    </article>
  );
}
