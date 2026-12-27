import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock3,
  History,
  Hand,
  Inbox,
  Lock,
  Locate,
  MapPin,
  Maximize2,
  Package,
  Scale,
  Truck,
  X,
  XCircle,
} from "lucide-react";

import {
  acceptVendorOffer,
  getPendingVendorOffers,
  getVendorOfferReceiverUrl,
  getVendorPickups,
  markVendorOnTheWay,
  markVendorPickupDone,
  rejectVendorOffer,
  sendVendorLiveLocation,
} from "../../../api/vendor";
import { PUSH_REASON_TEXT, ensurePushSubscription, getPushSupport } from "../../../utils/pushNotifications";
import { notify, startRinging, stopRinging } from "../../../utils/vendorAlerts";
import { openExternal } from "../../../utils/openExternal";
import { Button } from "../../ui/button";
import { EmptyState } from "../../ui/empty-state";
import { CollectionPagination, usePaginatedItems } from "../../ui/collection-pagination";
import PickupOfferDialog from "./PickupOfferDialog";
import CompletePickupDialog from "./CompletePickupDialog";
import ActivePickupCard from "./ActivePickupCard";
import { useNetworkStatus } from "./hooks/useNetworkStatus";
import { useOfferCountdown } from "./hooks/useOfferCountdown";
import {
  SCRAP_FALLBACK,
  formatDateTime,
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

// Google Maps implementation for the vendor home map.
// Requires VITE_GOOGLE_MAPS_API_KEY in the frontend env.

const OFFER_POLL_MS = 8000;
const PICKUPS_POLL_MS = 30000;
const LOCATION_SEND_MS = 20000;
const HEARTBEAT_MS = 60000;
const INDIA_CENTER = { lat: 22.5, lng: 79 };

// Marker colours (map API values, not theme colours).
const COLORS = { offer: "#f59e0b", job: "#4338ca", me: "#2563eb" };

const notificationsSupported = () => typeof window !== "undefined" && "Notification" in window;
const ALERTS_TIP_KEY = "gtc:alerts-tip-dismissed";

function isToday(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return d.toDateString() === new Date().toDateString();
}

function OfferRow({ offer, scrapNames, vendorLoc, selected, onReview, onShow }) {
  const { secondsLeft } = useOfferCountdown(offer);
  const customer = getCustomer(offer);
  const scrap = getScrapLabel(offer, scrapNames) || SCRAP_FALLBACK;
  const distance = getDistanceKm(offer, vendorLoc);
  const mm =
    typeof secondsLeft === "number"
      ? `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`
      : "";
  const urgent = typeof secondsLeft === "number" && secondsLeft <= 25;

  return (
    <article className="gt-offer-row" data-selected={selected ? "true" : "false"}>
      <div className="gt-offer-row__top">
        <span className="gt-avatar gt-avatar--sm" aria-hidden="true">{customer.display.charAt(0).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <div className="gt-job__name">{customer.display}</div>
          <div className="gt-job__sub">{scrap}</div>
        </div>
        {mm ? (
          <span className="gt-pill" data-tone={urgent ? "danger" : "warn"} aria-label={`${mm} left to reply`}>
            <Clock3 className="size-3.5" aria-hidden="true" /> {mm}
          </span>
        ) : null}
      </div>
      <div className="gt-nearby__meta">
        <span><Scale className="size-3.5" aria-hidden="true" /> {formatWeight(getEstimatedQty(offer))}</span>
        <span><MapPin className="size-3.5" aria-hidden="true" /> {formatDistance(distance)}</span>
      </div>
      <div className="gt-offer-row__actions">
        <Button className="flex-1" onClick={onReview}>Review and accept</Button>
        <Button variant="outline" onClick={onShow}>On map</Button>
      </div>
    </article>
  );
}

function HistoryRow({ item, scrapNames }) {
  const customer = getCustomer(item);
  const cancelled = item.status === "cancelled";
  const when = item.completed_at || item.cancelled_at || item.created_at;
  return (
    <article className="gt-history">
      <div className="gt-history__top">
        <div className="min-w-0">
          <div className="gt-job__name">{customer.display}</div>
          <div className="gt-job__sub">{formatDateTime(when)}</div>
        </div>
        <span className="gt-pill" data-tone={cancelled ? "danger" : "success"}>
          {cancelled ? <XCircle className="size-3.5" aria-hidden="true" /> : <CheckCircle2 className="size-3.5" aria-hidden="true" />}
          {cancelled ? "Cancelled" : "Completed"}
        </span>
      </div>
      <div className="gt-nearby__meta">
        <span><Package className="size-3.5" aria-hidden="true" /> {getScrapLabel(item, scrapNames) || SCRAP_FALLBACK}</span>
        <span><Scale className="size-3.5" aria-hidden="true" /> {formatWeight(getEstimatedQty(item))}</span>
      </div>
      {getAddress(item) ? <p className="gt-job__address">{getAddress(item)}</p> : null}
      {cancelled && item.cancel_reason ? <p className="gt-job__address">Reason: {item.cancel_reason}</p> : null}
    </article>
  );
}

export default function PickupMap({ vendorId, available = true, active = true, scrapNames, onStatsChange, reloadKey = 0 }) {
  const { online } = useNetworkStatus();
  const live = online && available;

  // --- state -----------------------------------------------------------------
  const [vendorLoc, setVendorLoc] = useState(null);
  const vendorLocRef = useRef(null);
  vendorLocRef.current = vendorLoc;
  const [locationState, setLocationState] = useState(
    typeof navigator !== "undefined" && navigator.geolocation ? "pending" : "unsupported"
  ); // pending | granted | denied | unsupported
  const [locationAttempt, setLocationAttempt] = useState(0);
  const [mapState, setMapState] = useState("idle"); // idle | loading | ready | error | disabled
  const [mapError, setMapError] = useState("");

  const [offers, setOffers] = useState([]);
  const [dialogOfferId, setDialogOfferId] = useState(null);
  const [offerVisualState, setOfferVisualState] = useState(null); // accepted | rejected
  const [decisionPending, setDecisionPending] = useState(false);

  // Pickups come from the customer system (server). Accepted offers are shown
  // immediately (optimistic) until the server list includes them.
  const [serverActive, setServerActive] = useState([]);
  const [serverHistory, setServerHistory] = useState([]);
  const [pickupsLoaded, setPickupsLoaded] = useState(false);
  const [optimisticJobs, setOptimisticJobs] = useState([]);
  const [statusOverride, setStatusOverride] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [tripPendingId, setTripPendingId] = useState(null);

  const [completing, setCompleting] = useState(null);
  const [completePending, setCompletePending] = useState(false);
  const [completeDone, setCompleteDone] = useState(false);

  const [segment, setSegment] = useState("requests"); // requests | active | history
  const [areaLabels, setAreaLabels] = useState({});
  const [pushEnabled, setPushEnabled] = useState(
    notificationsSupported() && window.Notification.permission === "granted"
  );
  const [banner, setBanner] = useState(null);
  // The map ignores scrolling and dragging until the vendor taps it, so the
  // page scrolls normally on phones and with a mouse wheel.
  const [mapUnlocked, setMapUnlocked] = useState(false);
  // The "turn on notifications" tip can be hidden, but returns after a day while they are still off.
  const [alertsTipDismissed, setAlertsTipDismissed] = useState(() => {
    try {
      const at = Number(window.localStorage.getItem(ALERTS_TIP_KEY));
      return Number.isFinite(at) && at > 0 && Date.now() - at < 24 * 3600 * 1000;
    } catch (_e) {
      return false;
    }
  });

  // --- refs ------------------------------------------------------------------
  const mapEl = useRef(null);
  const mapObj = useRef(null);
  const markersRef = useRef(new Map());
  const markerSigRef = useRef("");
  const lastSentRef = useRef(0);
  const sentDiscoverabilityRef = useRef(false);
  const dismissedRef = useRef(new Set());
  const handledRef = useRef(new Set());
  const jobIdsRef = useRef(new Set());
  const dialogIdRef = useRef(null);
  const liveRef = useRef(live);
  const timersRef = useRef([]);
  // Alert bookkeeping: what the vendor has already been told about.
  const seenOfferIdsRef = useRef(new Set());
  const lastOffersRef = useRef(new Map());
  const lastActiveIdsRef = useRef(null);
  const closedHereRef = useRef(new Set());
  const segmentChosenRef = useRef(false);

  const addTimer = (fn, ms) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };
  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);

  // --- map configuration -----------------------------------------------------
  const KEY =
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
    (typeof window !== "undefined" ? window.localStorage.getItem("scrapco_gmaps_key") : null) ||
    null;
  const BILLING_ENABLED = String(import.meta.env.VITE_BILLING_ENABLED ?? "true").toLowerCase() === "true";
  const MAP_ENABLED = BILLING_ENABLED && !!KEY;
  const mapDisabledReason = !BILLING_ENABLED
    ? "Maps are turned off for this app."
    : !KEY
      ? "Google Maps key is missing. Add VITE_GOOGLE_MAPS_API_KEY and restart."
      : "";

  // --- derived ---------------------------------------------------------------
  const serverHistoryIds = useMemo(() => new Set(serverHistory.map((p) => getRequestId(p))), [serverHistory]);

  const jobs = useMemo(() => {
    const byId = new Map();
    for (const p of serverActive) byId.set(getRequestId(p), p);
    for (const p of optimisticJobs) {
      const id = getRequestId(p);
      if (!byId.has(id) && !serverHistoryIds.has(id)) byId.set(id, p);
    }
    return [...byId.values()].map((p) => {
      const id = getRequestId(p);
      return { ...p, status: statusOverride[id] || p.status || "assigned" };
    });
  }, [serverActive, optimisticJobs, serverHistoryIds, statusOverride]);

  const dialogOffer = useMemo(
    () => offers.find((o) => getRequestId(o) === dialogOfferId) || null,
    [offers, dialogOfferId]
  );
  const { secondsLeft: offerSecondsLeft, progress: offerProgress } = useOfferCountdown(dialogOffer);

  const selectedJob = useMemo(() => {
    if (!jobs.length) return null;
    return jobs.find((p) => getRequestId(p) === selectedId) || jobs[0];
  }, [jobs, selectedId]);

  const { paginatedItems: pagedHistory, paginationProps: historyPagination } = usePaginatedItems(serverHistory);

  const doneToday = serverHistory.filter((h) => h.status === "completed" && isToday(h.completed_at || h.created_at)).length;

  useEffect(() => {
    jobIdsRef.current = new Set(jobs.map((p) => getRequestId(p)));
  }, [jobs]);
  useEffect(() => {
    dialogIdRef.current = dialogOfferId;
  }, [dialogOfferId]);

  // Report counts to the dashboard home.
  useEffect(() => {
    onStatsChange?.({ pending: offers.length, active: jobs.length, doneToday });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offers.length, jobs.length, doneToday]);

  // --- pickups (server) ------------------------------------------------------
  const loadPickups = useCallback(async () => {
    if (!vendorId) return;
    try {
      const result = await getVendorPickups();
      if (!result.available) {
        setPickupsLoaded(true);
        return;
      }
      // Tell the vendor about pickups that changed elsewhere: a customer chose
      // their offer, or cancelled / switched partner.
      const nextIds = new Set(result.active.map((p) => getRequestId(p)));
      const prevIds = lastActiveIdsRef.current;
      if (prevIds) {
        for (const p of result.active) {
          const id = getRequestId(p);
          if (prevIds.has(id) || handledRef.current.has(id)) continue;
          const who = getCustomer(p).display;
          notify({
            kind: "success",
            title: "New pickup assigned to you",
            body: `${who} chose you. It is in Active pickups.`,
            tag: `assigned-${id}`,
          });
          setSegment("active");
          setSelectedId(id);
        }
        for (const id of prevIds) {
          if (nextIds.has(id) || closedHereRef.current.has(id)) continue;
          const finished = result.history.find((h) => getRequestId(h) === id);
          if (finished?.status === "completed") continue;
          notify({
            kind: "warn",
            title: finished?.status === "cancelled" ? "Pickup cancelled by the customer" : "Customer chose another partner",
            body: finished?.status === "cancelled"
              ? `${getCustomer(finished).display} cancelled this pickup. You do not need to go.`
              : "This pickup was removed from your list. You do not need to go.",
            tag: `removed-${id}`,
          });
        }
      }
      lastActiveIdsRef.current = nextIds;

      setServerActive(result.active);
      setServerHistory(result.history);
      setPickupsLoaded(true);

      // Drop optimistic entries and overrides the server has caught up with.
      const serverIds = new Set([...result.active, ...result.history].map((p) => getRequestId(p)));
      setOptimisticJobs((prev) => prev.filter((p) => !serverIds.has(getRequestId(p))));
      setStatusOverride((prev) => {
        const next = { ...prev };
        for (const p of [...result.active, ...result.history]) {
          const id = getRequestId(p);
          if (next[id] && (next[id] === p.status || p.status === "completed" || p.status === "cancelled")) delete next[id];
        }
        return next;
      });
    } catch (_e) {
      setPickupsLoaded(true);
      // keep the last known lists; the next poll retries
    }
  }, [vendorId]);

  useEffect(() => {
    if (!vendorId || !online) return undefined;
    loadPickups();
    const id = setInterval(loadPickups, PICKUPS_POLL_MS);
    return () => clearInterval(id);
  }, [vendorId, online, loadPickups]);
  // An order taken from the Orders board: show it under Active pickups right away.
  useEffect(() => {
    if (reloadKey) loadPickups();
  }, [reloadKey, loadPickups]);

  // --- location --------------------------------------------------------------
  const sendLocation = useCallback(
    async ({ lat, lng }, { force = false } = {}) => {
      if (!vendorId || !liveRef.current) return;
      const now = Date.now();
      if (!force && now - lastSentRef.current < LOCATION_SEND_MS) return;
      lastSentRef.current = now;

      const payload = { vendor_id: vendorId, latitude: lat, longitude: lng };
      // The offer address is registered once per session; later pings only move the vendor.
      if (!sentDiscoverabilityRef.current) payload.offer_url = getVendorOfferReceiverUrl();
      try {
        await sendVendorLiveLocation(payload);
        sentDiscoverabilityRef.current = true;
      } catch (_e) {
        // retried on the next GPS update
      }
    },
    [vendorId]
  );

  useEffect(() => {
    if (!vendorId || typeof navigator === "undefined" || !navigator.geolocation) return undefined;
    let first = true;
    const onPosition = (pos) => {
      const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setVendorLoc(next);
      setLocationState("granted");
      sendLocation(next, { force: first });
      first = false;
    };
    const onError = (e) => {
      if (e?.code === 1) setLocationState("denied");
    };
    const watchId = navigator.geolocation.watchPosition(onPosition, onError, {
      enableHighAccuracy: true,
      maximumAge: 15000,
      timeout: 20000,
    });
    return () => navigator.geolocation.clearWatch(watchId);
  }, [vendorId, sendLocation, locationAttempt]);

  // Going online again: announce the current position right away.
  useEffect(() => {
    if (live && vendorLoc) sendLocation(vendorLoc, { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);
  // Heartbeat: a phone lying still may not report new GPS fixes, so re-send the
  // last position every minute while online. The dispatcher offers new pickups
  // to vendors seen in the last few minutes first.
  useEffect(() => {
    if (!live) return undefined;
    const id = setInterval(() => {
      if (vendorLocRef.current) sendLocation(vendorLocRef.current, { force: true });
    }, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [live, sendLocation]);

  // --- offers (polling) ------------------------------------------------------
  const pollOffers = useCallback(async () => {
    if (!vendorId || !liveRef.current) return;
    try {
      const list = await getPendingVendorOffers(vendorId);
      const cleaned = (Array.isArray(list) ? list : [])
        .map((o) => ({ ...o, received_at: o?.received_at || o?.receivedAt || new Date().toISOString() }))
        .filter((o) => {
          const id = getRequestId(o);
          if (!id) return false;
          // Keep the offer open in the dialog while its accept/reject animation plays.
          if (id === dialogIdRef.current) return true;
          return !handledRef.current.has(id) && !jobIdsRef.current.has(id);
        });
      // New requests ring; requests that vanish unanswered get a short notice.
      const nextMap = new Map(cleaned.map((o) => [getRequestId(o), o]));
      for (const [id, o] of nextMap) {
        if (seenOfferIdsRef.current.has(id)) continue;
        seenOfferIdsRef.current.add(id);
        const dist = getDistanceKm(o, vendorLocRef.current);
        notify({
          kind: "request",
          silent: true, // the ring loop plays the tune
          title: "New pickup request",
          body: [getScrapLabel(o, scrapNames) || "Scrap", dist != null ? formatDistance(dist) : null].filter(Boolean).join(" · "),
          tag: `offer-${id}`,
        });
      }
      for (const [id] of lastOffersRef.current) {
        if (nextMap.has(id) || handledRef.current.has(id) || jobIdsRef.current.has(id)) continue;
        stopRinging(`offer:${id}`);
        notify({
          kind: "warn",
          title: "Request closed",
          body: "Another vendor took it, or the 2 minutes ran out.",
          tag: `closed-${id}`,
        });
      }
      lastOffersRef.current = nextMap;
      setOffers(cleaned);

      if (!dialogIdRef.current) {
        const next = cleaned.find((o) => !dismissedRef.current.has(getRequestId(o)));
        if (next) {
          setDialogOfferId(getRequestId(next));
          setSegment("requests");
        }
      }
    } catch (_e) {
      // keep the last known list; the next poll retries
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorId]);

  useEffect(() => {
    if (!vendorId || !live) {
      // Offline: no new requests are shown or accepted.
      setOffers([]);
      setDialogOfferId(null);
      return undefined;
    }
    pollOffers();
    const id = setInterval(pollOffers, OFFER_POLL_MS);
    return () => clearInterval(id);
  }, [vendorId, live, pollOffers]);

  // Ring while a request is waiting for an answer in the dialog.
  useEffect(() => {
    if (!dialogOfferId || offerVisualState) return undefined;
    const key = `offer:${dialogOfferId}`;
    startRinging(key);
    return () => stopRinging(key);
  }, [dialogOfferId, offerVisualState]);

  // Open the list where the action is: requests first, otherwise active pickups.
  useEffect(() => {
    if (segmentChosenRef.current || !pickupsLoaded) return;
    segmentChosenRef.current = true;
    if (!offers.length && jobs.length) setSegment("active");
  }, [pickupsLoaded, offers.length, jobs.length]);

  // Close the dialog when its offer disappears (expired or taken).
  useEffect(() => {
    if (dialogOfferId && !offers.some((o) => getRequestId(o) === dialogOfferId) && !offerVisualState) {
      setDialogOfferId(null);
    }
  }, [offers, dialogOfferId, offerVisualState]);

  // --- Google Maps -----------------------------------------------------------
  const initMap = useCallback(() => {
    if (!MAP_ENABLED || !mapEl.current || !window.google?.maps) return;
    try {
      if (!mapObj.current) {
        mapObj.current = new window.google.maps.Map(mapEl.current, {
          center: INDIA_CENTER,
          zoom: 5,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          clickableIcons: false,
          gestureHandling: "none",
          keyboardShortcuts: false,
        });
      }
      setMapState("ready");
      setMapError("");
    } catch (e) {
      console.error("Failed to initialize Google Map", e);
      setMapState("error");
      setMapError(e?.message ? String(e.message) : "Could not start the map");
    }
  }, [MAP_ENABLED]);

  useEffect(() => {
    if (!MAP_ENABLED) {
      setMapState("disabled");
      setMapError(mapDisabledReason);
      return undefined;
    }
    setMapState("loading");
    setMapError("");

    if (window.google?.maps) {
      initMap();
      return undefined;
    }

    const existing = document.querySelector("script[data-gmapi]");
    if (existing) {
      const onLoad = () => initMap();
      existing.addEventListener("load", onLoad);
      return () => existing.removeEventListener("load", onLoad);
    }

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${KEY}`;
    script.async = true;
    script.defer = true;
    script.setAttribute("data-gmapi", "true");
    script.onload = () => {
      if (!window.google?.maps) {
        setMapState("error");
        setMapError("Google Maps loaded but did not start. Check the API key and billing.");
        return;
      }
      initMap();
    };
    script.onerror = () => {
      setMapState("error");
      setMapError("Could not load Google Maps. Check your internet connection.");
    };
    document.head.appendChild(script);
    return undefined;
  }, [KEY, MAP_ENABLED, mapDisabledReason, initMap]);

  const pinIcon = useCallback((color, big) => {
    const g = window.google.maps;
    const k = big ? 1.25 : 1;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="46" viewBox="0 0 36 46">` +
      `<path d="M18 1C9 1 2 8 2 17c0 12 16 28 16 28s16-16 16-28C34 8 27 1 18 1z" fill="${color}" stroke="#ffffff" stroke-width="2.5"/>` +
      `<circle cx="18" cy="17" r="6" fill="#ffffff"/></svg>`;
    return {
      url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
      scaledSize: new g.Size(36 * k, 46 * k),
      anchor: new g.Point(18 * k, 46 * k),
    };
  }, []);

  const fitAll = useCallback(() => {
    if (!mapObj.current || !window.google?.maps) return;
    const bounds = new window.google.maps.LatLngBounds();
    let count = 0;
    for (const marker of markersRef.current.values()) {
      const pos = marker.getPosition?.();
      if (pos) {
        bounds.extend(pos);
        count += 1;
      }
    }
    if (!count) return;
    if (count === 1) {
      mapObj.current.setCenter(bounds.getCenter());
      mapObj.current.setZoom(15);
    } else {
      mapObj.current.fitBounds(bounds, 56);
    }
  }, []);

  const focusOn = useCallback((coords, zoom = 16) => {
    if (!coords || !mapObj.current) return;
    mapObj.current.panTo({ lat: coords.lat, lng: coords.lng });
    mapObj.current.setZoom(zoom);
    setMapUnlocked(true);
    document.querySelector(".gt-mapcard")?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, []);

  // Keep markers in sync with: me, new requests, accepted pickups.
  useEffect(() => {
    if (mapState !== "ready" || !mapObj.current || !window.google?.maps) return;
    const g = window.google.maps;

    const wanted = [];
    if (vendorLoc) wanted.push({ key: "me", kind: "me", pos: vendorLoc, title: "You are here" });
    offers.forEach((o) => {
      const c = getCoords(o);
      const id = getRequestId(o);
      if (c) wanted.push({ key: `offer:${id}`, kind: "offer", pos: c, title: "New request", onClick: () => { setSegment("requests"); setDialogOfferId(id); } });
    });
    jobs.forEach((p) => {
      const c = getCoords(p);
      const id = getRequestId(p);
      if (c) wanted.push({ key: `job:${id}`, kind: "job", pos: c, title: "Accepted pickup", selected: selectedJob && getRequestId(selectedJob) === id, onClick: () => { setSegment("active"); setSelectedId(id); } });
    });

    const existing = markersRef.current;
    const wantedKeys = new Set(wanted.map((w) => w.key));
    for (const [key, marker] of existing.entries()) {
      if (!wantedKeys.has(key)) {
        marker.setMap(null);
        existing.delete(key);
      }
    }

    for (const w of wanted) {
      const icon =
        w.kind === "me"
          ? { path: g.SymbolPath.CIRCLE, scale: 9, fillColor: COLORS.me, fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: 3 }
          : pinIcon(COLORS[w.kind], w.selected);
      let marker = existing.get(w.key);
      if (!marker) {
        marker = new g.Marker({ position: w.pos, map: mapObj.current, title: w.title, icon, zIndex: w.kind === "offer" ? 30 : w.kind === "job" ? 20 : 40 });
        existing.set(w.key, marker);
      } else {
        marker.setPosition(w.pos);
        marker.setIcon(icon);
      }
      g.event.clearListeners(marker, "click");
      if (w.onClick) marker.addListener("click", w.onClick);
    }

    // Re-fit only when the set of markers changed (not on every GPS tick).
    const sig = [...wantedKeys].filter((k) => k !== "me").sort().join("|") + (vendorLoc ? "|me" : "");
    if (sig !== markerSigRef.current) {
      const hadNone = markerSigRef.current === "";
      markerSigRef.current = sig;
      if (wantedKeys.size) {
        if (hadNone && wantedKeys.size === 1 && wantedKeys.has("me")) {
          mapObj.current.setCenter(vendorLoc);
          mapObj.current.setZoom(14);
        } else {
          fitAll();
        }
      }
    }
  }, [mapState, vendorLoc, offers, jobs, selectedJob, pinIcon, fitAll]);

  // Map lock: tap the map to move it; it locks again when scrolled away or on another tab.
  useEffect(() => {
    if (mapState !== "ready" || !mapObj.current) return;
    mapObj.current.setOptions({ gestureHandling: mapUnlocked ? "greedy" : "none", keyboardShortcuts: mapUnlocked });
  }, [mapState, mapUnlocked]);
  useEffect(() => {
    if (!active) setMapUnlocked(false);
  }, [active]);
  useEffect(() => {
    if (!mapUnlocked || !mapEl.current || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(([entry]) => {
      if (entry && entry.intersectionRatio < 0.35) setMapUnlocked(false);
    }, { threshold: [0, 0.35] });
    io.observe(mapEl.current);
    return () => io.disconnect();
  }, [mapUnlocked]);

  // The map is hidden (not unmounted) on other tabs; repaint when it comes back.
  useEffect(() => {
    if (!active || !mapObj.current || !window.google?.maps) return undefined;
    const id = setTimeout(() => {
      window.google.maps.event.trigger(mapObj.current, "resize");
      fitAll();
    }, 60);
    return () => clearTimeout(id);
  }, [active, fitAll]);

  // Clear markers on unmount.
  useEffect(() => {
    const markers = markersRef.current;
    return () => {
      for (const marker of markers.values()) marker.setMap(null);
      markers.clear();
      mapObj.current = null;
    };
  }, []);

  // Reverse-geocode a short area label for items without an address.
  const reverseGeocode = useCallback(
    (lat, lng) =>
      new Promise((resolve) => {
        if (!window.google?.maps?.Geocoder) return resolve("");
        try {
          new window.google.maps.Geocoder().geocode({ location: { lat, lng } }, (results, status) => {
            if (status !== "OK" || !results?.length) return resolve("");
            const formatted = results[0]?.formatted_address || "";
            resolve(formatted.split(",").slice(0, 2).join(",").trim() || formatted);
          });
        } catch (_e) {
          resolve("");
        }
      }),
    []
  );

  useEffect(() => {
    if (mapState !== "ready") return;
    const targets = [dialogOffer, selectedJob, completing].filter(Boolean);
    targets.forEach(async (item) => {
      const id = getRequestId(item);
      const coords = getCoords(item);
      if (!id || !coords || getAddress(item) || areaLabels[id]) return;
      const label = await reverseGeocode(coords.lat, coords.lng);
      if (label) setAreaLabels((prev) => (prev[id] ? prev : { ...prev, [id]: label }));
    });
  }, [mapState, dialogOffer, selectedJob, completing, areaLabels, reverseGeocode]);

  // --- actions ---------------------------------------------------------------
  const closeDialog = useCallback(() => {
    if (dialogIdRef.current) {
      dismissedRef.current.add(dialogIdRef.current);
      stopRinging(`offer:${dialogIdRef.current}`);
    }
    setDialogOfferId(null);
    setOfferVisualState(null);
  }, []);

  const decide = async (decision) => {
    if (decisionPending || !dialogOffer) return;
    if (!vendorId) return toast.error("Your vendor account is not ready. Please sign in again.");
    if (!online) return toast.error("You are offline.");
    const id = getRequestId(dialogOffer);
    if (!id) return toast.error("This request has no reference. It cannot be accepted.");

    setDecisionPending(true);
    try {
      if (decision === "accept") {
        await acceptVendorOffer({ vendor_id: vendorId, request_id: id });
        const coords = getCoords(dialogOffer);
        const customer = getCustomer(dialogOffer);
        const job = {
          request_id: id,
          status: "assigned",
          scrap_type: getScrapLabel(dialogOffer, scrapNames) || null,
          estimated_quantity: getEstimatedQty(dialogOffer),
          customer_name: customer.name || null,
          customer_email: customer.email || null,
          customer_phone: customer.phone || null,
          address: getAddress(dialogOffer) || areaLabels[id] || null,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
        };
        handledRef.current.add(id);
        stopRinging(`offer:${id}`);
        setOfferVisualState("accepted");
        setOptimisticJobs((prev) => (prev.some((p) => getRequestId(p) === id) ? prev : [job, ...prev]));
        setSelectedId(id);
        setSegment("active");
        setBanner({ type: "assigned" });
        addTimer(() => setBanner(null), 3500);
        addTimer(loadPickups, 1500);
        addTimer(() => {
          setOffers((prev) => prev.filter((o) => getRequestId(o) !== id));
          setDialogOfferId(null);
          setOfferVisualState(null);
        }, 900);
      } else {
        await rejectVendorOffer({ vendor_id: vendorId, request_id: id });
        handledRef.current.add(id);
        stopRinging(`offer:${id}`);
        setOfferVisualState("rejected");
        toast("Request passed to another vendor");
        addTimer(() => {
          setOffers((prev) => prev.filter((o) => getRequestId(o) !== id));
          setDialogOfferId(null);
          setOfferVisualState(null);
        }, 450);
      }
    } catch (e) {
      const gone = e?.status === 409 || e?.status === 400 || e?.status === 404;
      if (gone) {
        stopRinging(`offer:${id}`);
        notify({ kind: "warn", title: "This request is no longer available", body: "Another vendor took it first.", tag: `closed-${id}` });
        handledRef.current.add(id);
        setOffers((prev) => prev.filter((o) => getRequestId(o) !== id));
        setDialogOfferId(null);
      } else {
        toast.error(`${decision === "accept" ? "Could not accept" : "Could not reject"}: ${e?.message || "Please try again"}`);
      }
    } finally {
      setDecisionPending(false);
    }
  };

  const openDirections = (job) => {
    const dest = getCoords(job);
    if (!dest) return toast.error("This pickup has no map location.");
    const destination = `${dest.lat},${dest.lng}`;
    const origin = vendorLoc ? `&origin=${encodeURIComponent(`${vendorLoc.lat},${vendorLoc.lng}`)}` : "";
    // Opens Google Maps on top of the app; the app itself stays where it is.
    openExternal(`https://www.google.com/maps/dir/?api=1${origin}&destination=${encodeURIComponent(destination)}&travelmode=driving`);
  };

  const showJobOnMap = (job) => {
    setSelectedId(getRequestId(job));
    focusOn(getCoords(job));
  };

  const startTrip = async (job) => {
    const id = getRequestId(job);
    if (!id || tripPendingId) return;
    if (!online) {
      openDirections(job);
      return toast.error("You are offline. The customer was not told you are on the way.");
    }
    setTripPendingId(id);
    // Send the "on the way" update first and mark it keepalive, so it still reaches the server
    // when the phone switches to Google Maps a moment later. Navigation opens right after, in the
    // same tap, because browsers only allow opening links straight from a tap.
    const update = markVendorOnTheWay({ vendor_id: vendorId, request_id: id }, { keepalive: true });
    openDirections(job);
    try {
      await update;
      setStatusOverride((prev) => ({ ...prev, [id]: "on_the_way" }));
      toast.success("The customer has been told you are on the way");
    } catch (e) {
      toast.error(`Could not update the status: ${e?.message || "Please try again"}`);
    } finally {
      setTripPendingId(null);
    }
  };

  const confirmComplete = async () => {
    const job = completing;
    const id = getRequestId(job);
    if (!job || !id || completePending) return;
    setCompletePending(true);
    try {
      const payload = { vendor_id: vendorId, request_id: id };
      try {
        await markVendorPickupDone(payload);
      } catch (first) {
        // The customer system only allows completion after "on the way".
        if (first?.status !== 409) throw first;
        try {
          await markVendorOnTheWay(payload);
        } catch (_ignored) {
          // still try to complete
        }
        await markVendorPickupDone(payload);
      }

      setCompleteDone(true);
      closedHereRef.current.add(id);
      setStatusOverride((prev) => ({ ...prev, [id]: "completed" }));
      // Show it in history straight away; the next server refresh replaces it.
      setServerHistory((prev) =>
        prev.some((p) => getRequestId(p) === id)
          ? prev
          : [{ ...job, status: "completed", completed_at: new Date().toISOString() }, ...prev]
      );
      setServerActive((prev) => prev.filter((p) => getRequestId(p) !== id));
      setOptimisticJobs((prev) => prev.filter((p) => getRequestId(p) !== id));
      setBanner({ type: "completed" });
      addTimer(() => setBanner(null), 3500);
      addTimer(() => {
        setCompleting(null);
        setCompleteDone(false);
        setSegment("history");
        loadPickups();
      }, 1400);
    } catch (e) {
      toast.error(`Could not complete the pickup: ${e?.message || "Please try again"}`);
    } finally {
      setCompletePending(false);
    }
  };

  const enableNotifications = async () => {
    try {
      const res = await ensurePushSubscription({ vendorId });
      if (res?.enabled) {
        setPushEnabled(true);
        toast.success("Notifications are on. You will be told about every new request.");
      } else {
        toast.error(PUSH_REASON_TEXT[res?.reason] || "Could not turn on notifications. Please try again.");
      }
    } catch (e) {
      toast.error(`Could not turn on alerts: ${e?.message || "Unknown error"}`);
    }
  };

  const goToMe = () => {
    if (vendorLoc) focusOn(vendorLoc, 15);
    else if (locationState === "denied") toast.error("Location is blocked. Allow location for this site in your browser settings.");
    else toast("Finding your location…");
  };

  const retryLocation = () => {
    setLocationState("pending");
    setLocationAttempt((n) => n + 1);
  };

  // Back from Google Maps (or any other app): refresh straight away instead of waiting for the
  // next timer, and repaint the map, which can come back blank after the phone slept.
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState === "hidden") return;
      loadPickups();
      pollOffers();
      if (mapObj.current && window.google?.maps) window.google.maps.event.trigger(mapObj.current, "resize");
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("online", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("online", wake);
    };
  }, [loadPickups, pollOffers]);

  // --- render ----------------------------------------------------------------
  const dialogAreaLabel = dialogOffer ? areaLabels[getRequestId(dialogOffer)] : "";
  const pushSupport = getPushSupport();
  // One thin tip at a time, so the work (requests and pickups) stays at the top of the screen.
  const showLocationTip = locationState === "denied" || locationState === "unsupported";
  const showAlertsTip =
    !showLocationTip && live && !pushEnabled && pushSupport !== "unsupported" && pushSupport !== "on" && !alertsTipDismissed;
  const dismissAlertsTip = () => {
    setAlertsTipDismissed(true);
    try {
      window.localStorage.setItem(ALERTS_TIP_KEY, String(Date.now()));
    } catch (_e) {}
  };

  return (
    <div className="gt-pickup vendor-pickup-map">
      {banner ? (
        <div className="pickup-status-banner" role="status">
          <div className="scrapco-pop gt-toast">
            <CheckCircle2 className="size-5" aria-hidden="true" />
            <div>
              <div className="gt-toast__title">{banner.type === "completed" ? "Pickup completed" : "Pickup accepted"}</div>
              <div className="gt-toast__sub">
                {banner.type === "completed" ? "Saved to your history." : "Tap “Start trip” when you leave."}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {showLocationTip ? (
        <div className="gt-setup gt-setup--slim" role="alert">
          <MapPin className="size-5" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className="gt-setup__title">
              {locationState === "unsupported" ? "Location is not available here" : "Location is off. Allow it to get nearby requests."}
            </div>
            {locationState === "unsupported" ? (
              <div className="gt-setup__text">Open the portal in Chrome or Safari.</div>
            ) : null}
          </div>
          {locationState === "denied" ? <Button variant="outline" onClick={retryLocation}>Try again</Button> : null}
        </div>
      ) : null}

      {showAlertsTip ? (
        <div className="gt-setup gt-setup--soft gt-setup--slim">
          <Bell className="size-5" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className="gt-setup__title">Get notified about new requests</div>
            {pushSupport === "install-needed" || pushSupport === "blocked" ? (
              <div className="gt-setup__text">{PUSH_REASON_TEXT[pushSupport]}</div>
            ) : null}
          </div>
          {pushSupport === "off" ? <Button variant="outline" onClick={enableNotifications}>Turn on</Button> : null}
          <button type="button" className="gt-setup__close" onClick={dismissAlertsTip} aria-label="Hide this tip">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="gt-pickup__grid">
        <section className="gt-mapcard" aria-label="Pickup map">
          <div className="gt-mapcard__wrap">
            {MAP_ENABLED ? (
              <div ref={mapEl} className="gt-map" />
            ) : (
              <div className="gt-map gt-map--off">
                <MapPin className="size-10" aria-hidden="true" />
                <p>Map is not available</p>
                <p className="gt-muted">{mapDisabledReason}</p>
              </div>
            )}

            {MAP_ENABLED && mapState === "ready" && !mapUnlocked ? (
              <button type="button" className="gt-map__lock" onClick={() => setMapUnlocked(true)} aria-label="Tap to move the map">
                <span className="gt-map__lock-hint">
                  <Hand className="size-4" aria-hidden="true" /> Tap to move the map
                </span>
              </button>
            ) : null}

            {mapState === "loading" ? <div className="gt-map__overlay"><span className="gt-spinner" aria-hidden="true" /> Loading map…</div> : null}
            {mapState === "error" ? <div className="gt-map__overlay gt-map__overlay--error" role="alert">{mapError}</div> : null}

            {MAP_ENABLED ? (
              <>
                <div className="gt-map__tools">
                  <button type="button" className="gt-map__tool" onClick={goToMe} aria-label="Go to my location" title="My location">
                    <Locate className="size-5" />
                  </button>
                  <button type="button" className="gt-map__tool" onClick={fitAll} aria-label="Show all pickups" title="Show all">
                    <Maximize2 className="size-5" />
                  </button>
                  {mapUnlocked ? (
                    <button type="button" className="gt-map__tool" data-on="true" onClick={() => setMapUnlocked(false)} aria-label="Lock the map" title="Lock the map">
                      <Lock className="size-5" />
                    </button>
                  ) : null}
                  {notificationsSupported() ? (
                    <button
                      type="button"
                      className="gt-map__tool"
                      data-on={pushEnabled ? "true" : "false"}
                      onClick={pushEnabled ? undefined : enableNotifications}
                      aria-label={pushEnabled ? "Alerts are on" : "Turn on alerts"}
                      title={pushEnabled ? "Alerts are on" : "Turn on alerts"}
                    >
                      {pushEnabled ? <BellRing className="size-5" /> : <Bell className="size-5" />}
                    </button>
                  ) : null}
                </div>
                <ul className="gt-map__legend" aria-label="Map legend">
                  <li><i style={{ background: COLORS.me }} /> You</li>
                  <li><i style={{ background: COLORS.offer }} /> New request</li>
                  <li><i style={{ background: COLORS.job }} /> Accepted</li>
                </ul>
              </>
            ) : null}
          </div>
        </section>

        <aside className="gt-side" aria-label="Pickups">
          <div className="gt-seg" role="group" aria-label="Pickup lists">
            <button type="button" aria-pressed={segment === "requests"} onClick={() => setSegment("requests")}>
              <Inbox className="size-4" aria-hidden="true" /> Requests
              {offers.length ? <b className="gt-seg__count">{offers.length}</b> : null}
            </button>
            <button type="button" aria-pressed={segment === "active"} onClick={() => setSegment("active")}>
              <Truck className="size-4" aria-hidden="true" /> Active
              {jobs.length ? <b className="gt-seg__count">{jobs.length}</b> : null}
            </button>
            <button type="button" aria-pressed={segment === "history"} onClick={() => setSegment("history")}>
              <History className="size-4" aria-hidden="true" /> History
            </button>
          </div>

          <div className="gt-side__body">
            {segment === "requests" ? (
              offers.length ? (
                <div className="gt-stack">
                  <h3 className="gt-side__heading">Waiting for your reply</h3>
                  {offers.map((offer) => {
                    const id = getRequestId(offer);
                    return (
                      <OfferRow
                        key={id}
                        offer={offer}
                        scrapNames={scrapNames}
                        vendorLoc={vendorLoc}
                        selected={dialogOfferId === id}
                        onReview={() => {
                          dismissedRef.current.add(id);
                          setDialogOfferId(id);
                        }}
                        onShow={() => focusOn(getCoords(offer))}
                      />
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  icon={Inbox}
                  title={available ? "No new requests right now" : "You are offline"}
                  message={
                    available
                      ? "New pickup requests appear here and ring."
                      : "Switch to Online at the top to start receiving pickup requests."
                  }
                />
              )
            ) : null}

            {segment === "active" ? (
              jobs.length ? (
                <div className="gt-stack">
                  {jobs.map((job) => {
                    const id = getRequestId(job);
                    return (
                      <ActivePickupCard
                        key={id}
                        pickup={job}
                        scrapNames={scrapNames}
                        areaLabel={areaLabels[id]}
                        vendorLoc={vendorLoc}
                        status={job.status}
                        online={online}
                        pending={tripPendingId === id || completePending}
                        selected={selectedJob && getRequestId(selectedJob) === id}
                        onSelect={() => showJobOnMap(job)}
                        onShowOnMap={() => showJobOnMap(job)}
                        onDirections={() => openDirections(job)}
                        onStartTrip={() => startTrip(job)}
                        onComplete={() => {
                          setCompleteDone(false);
                          setCompleting(job);
                        }}
                      />
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  icon={Truck}
                  title={pickupsLoaded ? "No active pickups" : "Loading your pickups…"}
                  message={pickupsLoaded ? "Accept a request and it will appear here with trip steps." : undefined}
                />
              )
            ) : null}

            {segment === "history" ? (
              serverHistory.length ? (
                <div className="gt-stack">
                  {pagedHistory.map((h) => (
                    <HistoryRow key={getRequestId(h)} item={h} scrapNames={scrapNames} />
                  ))}
                  <CollectionPagination {...historyPagination} label="Finished pickups" />
                </div>
              ) : (
                <EmptyState
                  icon={History}
                  title={pickupsLoaded ? "No finished pickups yet" : "Loading your history…"}
                  message={pickupsLoaded ? "Completed and cancelled pickups will be listed here." : undefined}
                />
              )
            ) : null}
          </div>
        </aside>
      </div>

      <PickupOfferDialog
        open={Boolean(dialogOffer)}
        offer={dialogOffer}
        areaLabel={dialogAreaLabel}
        vendorLoc={vendorLoc}
        scrapNames={scrapNames}
        online={online}
        pending={decisionPending}
        secondsLeft={offerSecondsLeft}
        progress={offerProgress}
        visualState={offerVisualState}
        onAccept={() => decide("accept")}
        onReject={() => decide("reject")}
        onClose={closeDialog}
      />

      <CompletePickupDialog
        pickup={completing}
        scrapNames={scrapNames}
        addressFallback={completing ? areaLabels[getRequestId(completing)] : ""}
        online={online}
        pending={completePending}
        done={completeDone}
        onConfirm={confirmComplete}
        onCancel={() => setCompleting(null)}
      />
    </div>
  );
}
