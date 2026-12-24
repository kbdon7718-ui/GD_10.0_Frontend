import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock3, IndianRupee, MapPin, Package, Scale, User, X } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog";
import { Button } from "../../ui/button";
import {
  SCRAP_FALLBACK,
  distanceKm as haversineKm,
  formatDistance,
  formatWeight,
  getAddress,
  getCoords,
  getCustomer,
  getDistanceKm,
  getEstimatedQty,
  getRequestId,
  getScrapLabel,
} from "./pickupFields";
import PhotoStrip, { getPhotos } from "./PhotoStrip";

function formatMmSs(totalSeconds) {
  const s = Math.max(0, Number(totalSeconds) || 0);
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(Math.floor(s % 60)).padStart(2, "0");
  return `${mm}:${ss}`;
}

function CountdownRing({ value, urgent, label }) {
  const v = Math.max(0, Math.min(100, Number(value ?? 0)));
  const radius = 24;
  const stroke = 5;
  const c = 2 * Math.PI * radius;
  const dash = (v / 100) * c;

  return (
    <div className="gt-ring" data-urgent={urgent ? "true" : "false"} aria-hidden="true">
      <svg width="64" height="64" viewBox="0 0 64 64">
        <circle className="gt-ring__track" cx="32" cy="32" r={radius} fill="transparent" strokeWidth={stroke} />
        <circle
          className="gt-ring__value"
          cx="32"
          cy="32"
          r={radius}
          fill="transparent"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
        />
      </svg>
      <span className="gt-ring__label">{label}</span>
    </div>
  );
}

function tryAlertNewOffer() {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate([150, 60, 150]);
    }
  } catch (_e) {}

  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 880;
    g.gain.value = 0.03;
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    setTimeout(() => {
      try {
        o.stop();
        ctx.close();
      } catch (_e) {}
    }, 180);
  } catch (_e) {
    // Autoplay restrictions may block audio; ignore.
  }
}

export default function PickupOfferDialog({
  open,
  offer,
  areaLabel,
  vendorLoc,
  scrapNames,
  online,
  pending,
  secondsLeft,
  progress,
  onAccept,
  onReject,
  onClose,
  visualState,
}) {
  const scrap = useMemo(() => getScrapLabel(offer, scrapNames) || SCRAP_FALLBACK, [offer, scrapNames]);
  const qty = useMemo(() => getEstimatedQty(offer), [offer]);
  const customer = useMemo(() => getCustomer(offer), [offer]);
  const area = useMemo(() => getAddress(offer) || String(areaLabel || "").trim(), [offer, areaLabel]);
  const distance = useMemo(() => {
    const direct = getDistanceKm(offer, vendorLoc || null);
    if (direct != null) return direct;
    return haversineKm(vendorLoc || null, getCoords(offer));
  }, [offer, vendorLoc]);

  const photos = useMemo(() => getPhotos(offer), [offer]);
  const expectedAmount = Number(offer?.expected_amount ?? offer?.expectedAmount);
  const [expired, setExpired] = useState(false);
  const offerKey = getRequestId(offer);

  useEffect(() => {
    setExpired(false);
  }, [open, offerKey]);

  useEffect(() => {
    if (!open) return;
    tryAlertNewOffer();
    toast("New pickup request");
  }, [open, offerKey]);

  useEffect(() => {
    if (!open) return;
    if (pending) return;
    if (typeof secondsLeft !== "number") return;
    if (secondsLeft > 0) return;

    setExpired(true);
    const t = setTimeout(() => {
      try {
        onClose?.();
      } catch (_e) {}
    }, 650);
    return () => clearTimeout(t);
  }, [open, secondsLeft, pending, onClose]);

  const urgent = typeof secondsLeft === "number" ? secondsLeft <= 25 : false;
  const timeLabel = typeof secondsLeft === "number" ? formatMmSs(secondsLeft) : "02:00";
  const blocked = pending || !online || expired || visualState === "accepted";
  const initial = (customer.display || "C").trim().charAt(0).toUpperCase();

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? null : onClose?.())}>
      <DialogContent
        className={`gt-offer pickup-offer-dialog p-0 sm:max-w-md ${
          visualState === "rejected" || visualState === "expired" ? "scrapco-shake" : ""
        }`}
      >
        <div className="pickup-offer-dialog__body gt-offer__body">
          <DialogHeader className="gt-offer__head text-left">
            <div className="gt-offer__badge">
              <Package className="size-4" aria-hidden="true" /> New pickup request
            </div>
            <div className="gt-offer__headrow">
              <div className="min-w-0">
                <DialogTitle className="gt-offer__title">Accept this pickup?</DialogTitle>
                <DialogDescription className="gt-offer__sub">
                  Reply within 2 minutes or it goes to another vendor.
                </DialogDescription>
              </div>
              <CountdownRing value={typeof progress === "number" ? progress : 0} urgent={urgent} label={timeLabel} />
            </div>
          </DialogHeader>

          <div className="gt-offer__customer">
            <div className="gt-avatar" aria-hidden="true">
              {initial || <User className="size-4" />}
            </div>
            <div className="min-w-0">
              <div className="gt-muted-label">Customer</div>
              <div className="gt-offer__customer-name pickup-offer-dialog__value">{customer.display}</div>
              {customer.name && customer.email ? (
                <div className="gt-offer__customer-sub pickup-offer-dialog__value">{customer.email}</div>
              ) : null}
            </div>
          </div>

          <div className="gt-offer__facts">
            <div className="gt-fact gt-fact--wide">
              <div className="gt-fact__label"><Package className="size-3.5" aria-hidden="true" /> Scrap type</div>
              <div className="gt-fact__value pickup-offer-dialog__value">{scrap}</div>
            </div>
            <div className="gt-fact">
              <div className="gt-fact__label"><Scale className="size-3.5" aria-hidden="true" /> Est. weight</div>
              <div className="gt-fact__value">{formatWeight(qty)}</div>
            </div>
            <div className="gt-fact">
              <div className="gt-fact__label"><MapPin className="size-3.5" aria-hidden="true" /> Distance</div>
              <div className="gt-fact__value">{formatDistance(distance)}</div>
            </div>
            <div className="gt-fact gt-fact--wide">
              <div className="gt-fact__label"><Clock3 className="size-3.5" aria-hidden="true" /> Pickup area</div>
              <div className="gt-fact__value pickup-offer-dialog__value">{area || "Shown on the map"}</div>
            </div>
            {Number.isFinite(expectedAmount) && expectedAmount > 0 ? (
              <div className="gt-fact gt-fact--wide">
                <div className="gt-fact__label"><IndianRupee className="size-3.5" aria-hidden="true" /> Customer asks</div>
                <div className="gt-fact__value">₹{Math.round(expectedAmount).toLocaleString("en-IN")}</div>
              </div>
            ) : null}
          </div>

          <PhotoStrip photos={photos} size="sm" />

          {!online ? (
            <div className="gt-alert gt-alert--danger" role="alert">
              You are offline. Connect to the internet to accept or reject.
            </div>
          ) : null}
          {expired ? (
            <div className="gt-alert gt-alert--warn" role="status">This request has expired.</div>
          ) : null}
        </div>

        <div className="pickup-offer-dialog__actions gt-offer__actions">
          <Button
            variant="outline"
            className="gt-btn-lg"
            disabled={blocked}
            onClick={onReject}
          >
            <X aria-hidden="true" /> {pending ? "Sending…" : "Reject"}
          </Button>
          <Button
            className={`gt-btn-lg gt-btn-success ${!blocked ? "scrapco-pulse-glow" : ""}`}
            disabled={blocked}
            onClick={onAccept}
          >
            <CheckCircle2 aria-hidden="true" /> {pending ? "Accepting…" : expired ? "Expired" : "Accept pickup"}
          </Button>
        </div>

        {visualState === "accepted" ? (
          <div className="gt-offer__done" role="status">
            <div className="scrapco-pop gt-offer__done-card">
              <CheckCircle2 className="size-10" aria-hidden="true" />
              <div className="gt-offer__done-title">Pickup accepted</div>
              <div className="gt-muted">Tap “Start trip” to head to the customer.</div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
