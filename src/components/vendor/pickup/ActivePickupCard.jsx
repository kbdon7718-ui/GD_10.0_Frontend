import React from "react";
import { CheckCircle2, Clock3, IndianRupee, MapPin, Navigation, Package, Phone, Scale, Truck } from "lucide-react";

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

// What the vendor should do now, in plain words.
const NEXT_STEP = {
  assigned: "Next: call the customer to confirm, then tap “Start trip” when you leave.",
  on_the_way: "Next: weigh the scrap with the customer, pay them, then tap “Complete pickup”.",
};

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
      <div className="gt-job__top">
        <button type="button" className="gt-job__head" onClick={onSelect} aria-label={`Show ${customer.display} on the map`}>
          <span className="gt-avatar gt-avatar--sm" aria-hidden="true">
            {(customer.display || "C").charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 text-left">
            <span className="gt-job__name">{customer.display}</span>
            {customer.name && customer.email ? <span className="gt-job__sub">{customer.email}</span> : null}
          </span>
        </button>
        {customer.phone ? (
          <a className="gt-job__call" href={`tel:${customer.phone}`} aria-label={`Call ${customer.display}`}>
            <Phone className="size-4" aria-hidden="true" /> Call
          </a>
        ) : null}
      </div>

      <Stepper status={status} />
      {NEXT_STEP[status] ? <p className="gt-job__next">{NEXT_STEP[status]}</p> : null}

      <ul className="gt-job__rows">
        <li>
          <Package className="size-4" aria-hidden="true" />
          <span><b>{scrap}</b>{qty != null ? ` · ${formatWeight(qty)}` : ""}</span>
        </li>
        <li>
          <MapPin className="size-4" aria-hidden="true" />
          <span>
            {address || "Location shown on the map"}
            {distance != null ? <em> · {formatDistance(distance)}</em> : null}
          </span>
        </li>
        {pickup?.time_slot ? (
          <li>
            <Clock3 className="size-4" aria-hidden="true" />
            <span>Preferred time: {pickup.time_slot}</span>
          </li>
        ) : null}
        {Number.isFinite(agreed) && agreed > 0 ? (
          <li className="gt-job__price">
            <IndianRupee className="size-4" aria-hidden="true" />
            <span>Agreed price ₹{Math.round(agreed).toLocaleString("en-IN")}</span>
          </li>
        ) : qty == null ? null : (
          <li>
            <Scale className="size-4" aria-hidden="true" />
            <span>Pay by your rates after weighing</span>
          </li>
        )}
      </ul>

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
        <div className="gt-job__row gt-job__row--2">
          <Button variant="outline" onClick={onDirections}>
            <Navigation aria-hidden="true" /> Directions
          </Button>
          <Button variant="outline" disabled={pending} onClick={onShowOnMap}>
            <MapPin aria-hidden="true" /> On map
          </Button>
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
