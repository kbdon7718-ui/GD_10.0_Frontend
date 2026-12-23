import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock3,
  History,
  Inbox,
  Locate,
  Maximize2,
  MapPin,
  Package,
  Scale,
  Truck,
} from "lucide-react";

import {
  acceptVendorOffer,
  getPendingVendorOffers,
  getVendorOfferReceiverUrl,
  markVendorOnTheWay,
  markVendorPickupDone,
  rejectVendorOffer,
  sendVendorLiveLocation,
} from "../../../api/vendor";
import { listNearbyPickups, updatePickupVendorLocation } from "../../../api/pickup";
import { ensurePushSubscription } from "../../../utils/pushNotifications";
import { Button } from "../../ui/button";
import { EmptyState } from "../../ui/empty-state";
import { CollectionPagination, usePaginatedItems } from "../../ui/collection-pagination";
import PickupOfferDialog from "./PickupOfferDialog";
import CompletePickupDialog from "./CompletePickupDialog";
import ActivePickupCard from "./ActivePickupCard";
import PickupList from "./PickupList";
import VendorPickupHeader from "./VendorPickupHeader";
import { useNetworkStatus } from "./hooks/useNetworkStatus";
import { useOfferCountdown } from "./hooks/useOfferCountdown";
import {
  SCRAP_FALLBACK,
  formatDateTime,
  formatDistance,
  formatMoney,
  formatWeight,
  getAddress,
  getAmount,
  getCoords,
  getCustomer,
  getDistanceKm,
  getEstimatedQty,
  getRequestId,
  getScrapLabel,
} from "./pickupFields";

// Google Maps implementation for the vendor home map.
// Requires VITE_GOOGLE_MAPS_API_KEY in the frontend env.

const HISTORY_LIMIT = 50;
const OFFER_POLL_MS = 8000;
const NEARBY_POLL_MS = 30000;
const LOCATION_SEND_MS = 20000;
const INDIA_CENTER = { lat: 22.5, lng: 79 };

// Marker colours (map API values, not theme colours).
const COLORS = { offer: "#f59e0b", job: "#059669", near: "#6366f1", me: "#2563eb" };

function loadStored(key) {
  const empty = { assigned: [], statuses: {}, history: [] };
  if (!key || typeof window === "undefined") return empty;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) || "null");
    if (!parsed || typeof parsed !== "object") return empty;
    return {
      assigned: Array.isArray(parsed.assigned) ? parsed.assigned : [],
      statuses: parsed.statuses && typeof parsed.statuses === "object" ? parsed.statuses : {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, HISTORY_LIMIT) : [],
    };
  } catch (_e) {
    return empty;
  }
}

function isToday(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return d.toDateString() === now.toDateString();
}

function OfferRow({ offer, scrapNames, vendorLoc, selected, onReview, onShow }) {
  const { secondsLeft } = useOfferCountdown(offer);
  const customer = getCustomer(offer);
  const scrap = getScrapLabel(offer, scrapNames) || SCRAP_FALLBACK;
  const distance = getDistanceKm(offer, vendorLoc);
  const mm = typeof secondsLeft === "number" ? `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}` : "";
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
          <span className="gt-pill" data-tone={urgent ? "danger" : "warn"}>
            <Clock3 className="size-3.5" aria-hidden="true" /> {mm}
          </span>
        ) : null}
      </div>
      <div className="gt-nearby__meta">
        <span><Scale className="size-3.5" aria-hidden="true" /> {formatWeight(getEstimatedQty(offer))}</span>
        <span><MapPin className="size-3.5" aria-hidden="true" /> {formatDistance(distance)}</span>
      </div>
      <div className="gt-offer-row__actions">
        <Button className="flex-1" onClick={onReview}>Review &amp; accept</Button>
        <Button variant="outline" onClick={onShow}>On map</Button>
      </div>
    </article>
  );
}

export default function PickupMap({ vendorId, available = true, active = true, scrapNames, onStatsChange }) {
  const storageKey = vendorId ? `gtc:pickups:v1:${vendorId}` : null;
  const initialStored = useMemo(() => loadStored(storageKey), [storageKey]);

  const { online } = useNetworkStatus();

  // --- state -----------------------------------------------------------------
  const [vendorLoc, setVendorLoc] = useState(null);
  const [locationDenied, setLocationDenied] = useState(false);
  const [mapState, setMapState] = useState("idle"); // idle | loading | ready | error | disabled
  const [mapError, setMapError] = useState("");

  const [offers, setOffers] = useState([]);
  const [dialogOfferId, setDialogOfferId] = useState(null);
  const [offerVisualState, setOfferVisualState] = useState(null); // accepted | rejected
  const [decisionPending, setDecisionPending] = useState(false);

  const [assigned, setAssigned] = useState(initialStored.assigned);
  const [statuses, setStatuses] = useState(initialStored.statuses);
  const [history, setHistory] = useState(initialStored.history);
  const [selectedId, setSelectedId] = useState(null);
  const [tripPending, setTripPending] = useState(false);

  const [completing, setCompleting] = useState(null);
  const [completePending, setCompletePending] = useState(false);
  const [completeDone, setCompleteDone] = useState(false);

  const [nearby, setNearby] = useState([]);
  const [nearbyOffline, setNearbyOffline] = useState(false);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState(null);
  const [focusedNearId, setFocusedNearId] = useState(null);

  const [segment, setSegment] = useState("requests"); // requests | active | history
  const [areaLabels, setAreaLabels] = useState({});
  const [pushEnabled, setPushEnabled] = useState(
    typeof Notification !== "undefined" && Notification.permission === "granted"
  );
  const [banner, setBanner] = useState(null);

  // --- refs ------------------------------------------------------------------
  const mapEl = useRef(null);
  const mapObj = useRef(null);
  const markersRef = useRef(new Map());
  const markerSigRef = useRef("");
  const lastSentRef = useRef(0);
  const sentDiscoverabilityRef = useRef(false);
  const dismissedRef = useRef(new Set());
  const handledRef = useRef(new Set());
  const assignedIdsRef = useRef(new Set());
  const dialogIdRef = useRef(null);
  const timersRef = useRef([]);

  const addTimer = (fn, ms) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };
  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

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
  const dialogOffer = useMemo(
    () => offers.find((o) => getRequestId(o) === dialogOfferId) || null,
    [offers, dialogOfferId]
  );
  const { secondsLeft: offerSecondsLeft, progress: offerProgress } = useOfferCountdown(dialogOffer);

  const selectedJob = useMemo(() => {
    if (!assigned.length) return null;
    return assigned.find((p) => getRequestId(p) === selectedId) || assigned[0];
  }, [assigned, selectedId]);

  const knownIds = useMemo(() => {
    const ids = new Set();
    offers.forEach((o) => ids.add(getRequestId(o)));
    assigned.forEach((p) => ids.add(getRequestId(p)));
    return ids;
  }, [offers, assigned]);

  const nearbyOnly = useMemo(
    () => nearby.filter((p) => !p.request_id || !knownIds.has(String(p.request_id))),
    [nearby, knownIds]
  );

  const {
    paginatedItems: pagedHistory,
    paginationProps: historyPagination,
  } = usePaginatedItems(history);

  const mode = dialogOffer || offers.length ? "offer" : assigned.length ? "assigned" : "idle";

  useEffect(() => {
    assignedIdsRef.current = new Set(assigned.map((p) => getRequestId(p)));
  }, [assigned]);
  useEffect(() => {
    dialogIdRef.current = dialogOfferId;
  }, [dialogOfferId]);

  // Report counts to the dashboard home.
  useEffect(() => {
    onStatsChange?.({
      pending: offers.length,
      active: assigned.length,
      doneToday: history.filter((h) => isToday(h?.completed_at)).length,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offers.length, assigned.length, history]);

  // Persist what the vendor has accepted / completed so a refresh keeps it.
  useEffect(() => {
    if (!storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ assigned, statuses, history }));
    } catch (_e) {
      // storage may be full or blocked; the in-memory state still works
    }
  }, [storageKey, assigned, statuses, history]);

  // --- location --------------------------------------------------------------
  const sendLocation = useCallback(
    async ({ lat, lng }, { force = false } = {}) => {
      if (!vendorId) return;
      const now = Date.now();
      if (!force && now - lastSentRef.current < LOCATION_SEND_MS) return;
      lastSentRef.current = now;

      const payload = { vendor_id: vendorId, latitude: lat, longitude: lng };
      if (!sentDiscoverabilityRef.current) {
        sentDiscoverabilityRef.current = true;
        payload.offer_url = getVendorOfferReceiverUrl();
      }
      await Promise.allSettled([sendVendorLiveLocation(payload), updatePickupVendorLocation(payload)]);
    },
    [vendorId]
  );

  useEffect(() => {
    if (!vendorId || typeof navigator === "undefined" || !navigator.geolocation) return undefined;
    let first = true;
    const onPosition = (pos) => {
      const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setVendorLoc(next);
      setLocationDenied(false);
      sendLocation(next, { force: first });
      first = false;
    };
    const onError = (e) => {
      if (e?.code === 1) setLocationDenied(true);
    };
    const watchId = navigator.geolocation.watchPosition(onPosition, onError, {
      enableHighAccuracy: true,
      maximumAge: 15000,
      timeout: 15000,
    });
    return () => navigator.geolocation.clearWatch(watchId);
  }, [vendorId, sendLocation]);

  // --- offers (polling) ------------------------------------------------------
  const pollOffers = useCallback(async () => {
    if (!vendorId) return;
    try {
      const list = await getPendingVendorOffers(vendorId);
      const cleaned = (Array.isArray(list) ? list : [])
        .map((o) => {
          const receivedAt = o?.received_at || o?.receivedAt || new Date().toISOString();
          // Pin the expiry so the countdown does not restart on every poll.
          let expiresAt = o?.expires_at || o?.expiresAt;
          if (!expiresAt) {
            const ttl = Number(o?.ttl_seconds ?? o?.ttlSeconds ?? o?.expires_in ?? o?.expiresIn);
            const base = Date.parse(String(receivedAt));
            if (Number.isFinite(ttl) && ttl > 0 && !Number.isNaN(base)) {
              expiresAt = new Date(base + ttl * 1000).toISOString();
            }
          }
          return { ...o, received_at: receivedAt, ...(expiresAt ? { expires_at: expiresAt } : {}) };
        })
        .filter((o) => {
          const id = getRequestId(o);
          if (!id) return false;
          // Keep the offer open in the dialog while its accept/reject animation plays.
          if (id === dialogIdRef.current) return true;
          return !handledRef.current.has(id) && !assignedIdsRef.current.has(id);
        });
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
  }, [vendorId]);

  useEffect(() => {
    if (!vendorId || !online) return undefined;
    pollOffers();
    const id = setInterval(pollOffers, OFFER_POLL_MS);
    return () => clearInterval(id);
  }, [vendorId, online, pollOffers]);

  // Close the dialog when its offer disappears (expired or taken).
  useEffect(() => {
    if (dialogOfferId && !offers.some((o) => getRequestId(o) === dialogOfferId) && !offerVisualState) {
      setDialogOfferId(null);
    }
  }, [offers, dialogOfferId, offerVisualState]);

  // --- nearby open requests --------------------------------------------------
  const loadNearby = useCallback(async () => {
    if (!vendorId) return;
    setNearbyLoading(true);
    try {
      const result = await listNearbyPickups(vendorId, 10);
      setNearby(result.pickups);
      setNearbyOffline(result.offline);
      setNearbyError(null);
    } catch (e) {
      setNearbyError(e);
    } finally {
      setNearbyLoading(false);
    }
  }, [vendorId]);

  useEffect(() => {
    if (!vendorId || !online) return undefined;
    loadNearby();
    const id = setInterval(loadNearby, NEARBY_POLL_MS);
    return () => clearInterval(id);
  }, [vendorId, online, loadNearby]);

  // Reload the nearby list as soon as the first GPS fix is stored.
  const hasLoc = Boolean(vendorLoc);
  useEffect(() => {
    if (hasLoc) addTimer(loadNearby, 1500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLoc]);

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
          gestureHandling: "greedy",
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
    document.querySelector(".gt-mapcard")?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, []);

  // Keep markers in sync with: me, new requests, accepted pickups, nearby open requests.
  useEffect(() => {
    if (mapState !== "ready" || !mapObj.current || !window.google?.maps) return;
    const g = window.google.maps;

    const wanted = [];
    if (vendorLoc) wanted.push({ key: "me", kind: "me", pos: vendorLoc, title: "You are here" });
    offers.forEach((o) => {
      const c = getCoords(o);
      if (c) wanted.push({ key: `offer:${getRequestId(o)}`, kind: "offer", pos: c, title: "New request", onClick: () => { setSegment("requests"); setDialogOfferId(getRequestId(o)); } });
    });
    assigned.forEach((p) => {
      const c = getCoords(p);
      const id = getRequestId(p);
      if (c) wanted.push({ key: `job:${id}`, kind: "job", pos: c, title: "Accepted pickup", selected: selectedJob && getRequestId(selectedJob) === id, onClick: () => { setSegment("active"); setSelectedId(id); } });
    });
    nearbyOnly.forEach((p) => {
      const c = getCoords(p);
      if (c) wanted.push({ key: `near:${p.id}`, kind: "near", pos: c, title: "Open request nearby", onClick: () => { setSegment("requests"); setFocusedNearId(String(p.id)); } });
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
        marker = new g.Marker({ position: w.pos, map: mapObj.current, title: w.title, icon, zIndex: w.kind === "offer" ? 30 : w.kind === "job" ? 20 : w.kind === "me" ? 40 : 10 });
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
  }, [mapState, vendorLoc, offers, assigned, nearbyOnly, selectedJob, pinIcon, fitAll]);

  // The map is hidden (not unmounted) on other tabs; repaint when it comes back.
  useEffect(() => {
    if (!active || !mapObj.current || !window.google?.maps) return;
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
    if (dialogIdRef.current) dismissedRef.current.add(dialogIdRef.current);
    setDialogOfferId(null);
    setOfferVisualState(null);
  }, []);

  const decide = async (decision) => {
    if (decisionPending || !dialogOffer) return;
    if (!vendorId) return toast.error("Vendor account not ready. Please sign in again.");
    if (!online) return toast.error("You are offline.");
    const id = getRequestId(dialogOffer);
    if (!id) return toast.error("This request has no reference. Ask the customer to resend.");

    setDecisionPending(true);
    try {
      if (decision === "accept") {
        await acceptVendorOffer({ vendor_id: vendorId, request_id: id });
        const coords = getCoords(dialogOffer);
        const customer = getCustomer(dialogOffer);
        const job = {
          request_id: id,
          scrap_type: getScrapLabel(dialogOffer, scrapNames) || null,
          estimated_quantity: getEstimatedQty(dialogOffer),
          customer_name: customer.name || null,
          customer_email: customer.email || null,
          customer_phone: customer.phone || null,
          address: getAddress(dialogOffer) || areaLabels[id] || null,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          assigned_at: Date.now(),
        };
        handledRef.current.add(id);
        setOfferVisualState("accepted");
        setAssigned((prev) => (prev.some((p) => getRequestId(p) === id) ? prev : [job, ...prev]));
        setStatuses((prev) => ({ ...prev, [id]: "assigned" }));
        setSelectedId(id);
        setSegment("active");
        setBanner({ type: "assigned" });
        addTimer(() => setBanner(null), 3500);
        addTimer(() => {
          setOffers((prev) => prev.filter((o) => getRequestId(o) !== id));
          setDialogOfferId(null);
          setOfferVisualState(null);
        }, 900);
      } else {
        await rejectVendorOffer({ vendor_id: vendorId, request_id: id });
        handledRef.current.add(id);
        setOfferVisualState("rejected");
        toast("Request rejected");
        addTimer(() => {
          setOffers((prev) => prev.filter((o) => getRequestId(o) !== id));
          setDialogOfferId(null);
          setOfferVisualState(null);
        }, 450);
      }
    } catch (e) {
      const taken = e?.status === 409 || e?.status === 400;
      if (decision === "accept" && taken) {
        toast.error("This request is no longer available.");
        handledRef.current.add(id);
        setOffers((prev) => prev.filter((o) => getRequestId(o) !== id));
        setDialogOfferId(null);
      } else {
        toast.error(`${decision === "accept" ? "Accept" : "Reject"} failed: ${e?.message || "Please try again"}`);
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
    window.open(
      `https://www.google.com/maps/dir/?api=1${origin}&destination=${encodeURIComponent(destination)}&travelmode=driving`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const showJobOnMap = (job) => {
    setSelectedId(getRequestId(job));
    focusOn(getCoords(job));
  };

  const startTrip = async (job) => {
    const id = getRequestId(job);
    if (!id || tripPending) return;
    // Open navigation first: browsers block pop-ups opened after an await.
    openDirections(job);
    if (!online) return toast.error("You are offline. Status will not reach the customer.");
    setTripPending(true);
    try {
      await markVendorOnTheWay({ vendor_id: vendorId, request_id: id });
      setStatuses((prev) => ({ ...prev, [id]: "on_the_way" }));
      toast.success("Customer notified: you are on the way");
    } catch (e) {
      toast.error(`Could not update status: ${e?.message || "Please try again"}`);
    } finally {
      setTripPending(false);
    }
  };

  const confirmComplete = async () => {
    const job = completing;
    const id = getRequestId(job);
    if (!job || !id || completePending) return;
    setCompletePending(true);
    try {
      const payload = { vendor_id: vendorId, request_id: id };
      let resp;
      try {
        resp = await markVendorPickupDone(payload);
      } catch (first) {
        // The customer system only allows completion after "on the way".
        if (first?.status !== 409) throw first;
        try {
          await markVendorOnTheWay(payload);
        } catch (_ignored) {
          // still try to complete
        }
        resp = await markVendorPickupDone(payload);
      }

      const data = resp && typeof resp === "object" ? resp : {};
      const customer = getCustomer(job);
      const entry = {
        request_id: id,
        customer_name: customer.name || getCustomer(data).name || null,
        customer_email: customer.email || getCustomer(data).email || null,
        amount: getAmount(data) ?? getAmount(job),
        address: getAddress(job) || areaLabels[id] || null,
        scrap_type: getScrapLabel(job, scrapNames) || null,
        estimated_quantity: getEstimatedQty(job),
        completed_at: new Date().toISOString(),
      };

      setCompleteDone(true);
      setHistory((prev) => [entry, ...prev].slice(0, HISTORY_LIMIT));
      setStatuses((prev) => ({ ...prev, [id]: "completed" }));
      setBanner({ type: "completed" });
      addTimer(() => setBanner(null), 3500);
      addTimer(() => {
        setAssigned((prev) => prev.filter((p) => getRequestId(p) !== id));
        setCompleting(null);
        setCompleteDone(false);
        setSegment("history");
      }, 1400);
    } catch (e) {
      toast.error(`Could not complete: ${e?.message || "Please try again"}`);
    } finally {
      setCompletePending(false);
    }
  };

  const enableNotifications = async () => {
    try {
      const res = await ensurePushSubscription({ vendorId });
      if (res?.enabled) {
        setPushEnabled(true);
        toast.success("Alerts are on");
      } else {
        toast.error("Alerts could not be turned on. Allow notifications in the browser.");
      }
    } catch (e) {
      toast.error(`Alerts failed: ${e?.message || "Unknown error"}`);
    }
  };

  const goToMe = () => {
    if (vendorLoc) focusOn(vendorLoc, 15);
    else if (locationDenied) toast.error("Location is blocked. Allow location in browser settings.");
    else toast("Finding your location…");
  };

  // --- render ----------------------------------------------------------------
  const dialogAreaLabel = dialogOffer ? areaLabels[getRequestId(dialogOffer)] : "";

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

      <VendorPickupHeader
        mode={mode}
        online={online}
        available={available}
        activeCount={assigned.length}
        pendingCount={offers.length}
      />

      {locationDenied ? (
        <div className="gt-alert gt-alert--warn" role="alert">
          Location is blocked, so we cannot show you on the map or find requests near you. Allow location for this site in
          your browser settings.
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

            {mapState === "loading" ? <div className="gt-map__overlay"><span className="gt-spinner" aria-hidden="true" /> Loading map…</div> : null}
            {mapState === "error" ? <div className="gt-map__overlay gt-map__overlay--error" role="alert">{mapError}</div> : null}

            {MAP_ENABLED ? (
              <>
                <div className="gt-map__tools">
                  <button type="button" className="gt-map__tool" onClick={goToMe} aria-label="Go to my location" title="My location">
                    <Locate className="size-5" />
                  </button>
                  <button type="button" className="gt-map__tool" onClick={fitAll} aria-label="Show all requests" title="Show all">
                    <Maximize2 className="size-5" />
                  </button>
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
                </div>
                <ul className="gt-map__legend" aria-label="Map legend">
                  <li><i style={{ background: COLORS.me }} /> You</li>
                  <li><i style={{ background: COLORS.offer }} /> New request</li>
                  <li><i style={{ background: COLORS.job }} /> Accepted</li>
                  <li><i style={{ background: COLORS.near }} /> Nearby</li>
                </ul>
              </>
            ) : null}
          </div>
        </section>

        <aside className="gt-side" aria-label="Pickup requests">
          <div className="gt-seg" role="group" aria-label="Pickup lists">
            <button type="button" aria-pressed={segment === "requests"} onClick={() => setSegment("requests")}>
              <Inbox className="size-4" aria-hidden="true" /> Requests
              {offers.length ? <b className="gt-seg__count">{offers.length}</b> : null}
            </button>
            <button type="button" aria-pressed={segment === "active"} onClick={() => setSegment("active")}>
              <Truck className="size-4" aria-hidden="true" /> Active
              {assigned.length ? <b className="gt-seg__count">{assigned.length}</b> : null}
            </button>
            <button type="button" aria-pressed={segment === "history"} onClick={() => setSegment("history")}>
              <History className="size-4" aria-hidden="true" /> History
            </button>
          </div>

          <div className="gt-side__body">
            {segment === "requests" ? (
              <div className="gt-stack">
                {offers.length ? (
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
                ) : null}

                <div className="gt-stack">
                  <h3 className="gt-side__heading">Open requests near you</h3>
                  <PickupList
                    pickups={nearbyOnly}
                    offline={nearbyOffline}
                    loading={nearbyLoading}
                    error={nearbyError}
                    scrapNames={scrapNames}
                    focusedId={focusedNearId}
                    onRetry={loadNearby}
                    onFocus={(p) => {
                      setFocusedNearId(String(p.id));
                      focusOn(getCoords(p));
                    }}
                  />
                </div>
              </div>
            ) : null}

            {segment === "active" ? (
              assigned.length ? (
                <div className="gt-stack">
                  {assigned.map((job) => {
                    const id = getRequestId(job);
                    return (
                      <ActivePickupCard
                        key={id}
                        pickup={job}
                        scrapNames={scrapNames}
                        areaLabel={areaLabels[id]}
                        vendorLoc={vendorLoc}
                        status={statuses[id] || "assigned"}
                        online={online}
                        pending={tripPending || completePending}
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
                  title="No active pickups"
                  message="Accept a request and it will appear here with trip steps."
                />
              )
            ) : null}

            {segment === "history" ? (
              history.length ? (
                <div className="gt-stack">
                  {pagedHistory.map((h, index) => (
                    <article key={`${h.request_id}-${h.completed_at}-${index}`} className="gt-history">
                      <div className="gt-history__top">
                        <div className="min-w-0">
                          <div className="gt-job__name">{h.customer_name || h.customer_email || "Customer"}</div>
                          <div className="gt-job__sub">{formatDateTime(h.completed_at)}</div>
                        </div>
                        {formatMoney(h.amount) ? <div className="gt-history__amount">{formatMoney(h.amount)}</div> : null}
                      </div>
                      <div className="gt-nearby__meta">
                        <span><Package className="size-3.5" aria-hidden="true" /> {h.scrap_type || SCRAP_FALLBACK}</span>
                        <span><Scale className="size-3.5" aria-hidden="true" /> {formatWeight(h.estimated_quantity)}</span>
                      </div>
                      {h.address ? <p className="gt-job__address">{h.address}</p> : null}
                    </article>
                  ))}
                  <CollectionPagination {...historyPagination} label="Completed pickups" />
                </div>
              ) : (
                <EmptyState
                  icon={History}
                  title="No completed pickups yet"
                  message="Pickups you complete will be listed here."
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
