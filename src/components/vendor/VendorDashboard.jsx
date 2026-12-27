import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  BadgePercent,
  Bell,
  BookOpen,
  CheckCircle2,
  Home,
  Inbox,
  LogOut,
  Mail,
  Phone,
  Search,
  Store,
  Truck,
  User,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { CollectionPagination, usePaginatedItems } from "../ui/collection-pagination";
import { RoleLayout } from "../RoleLayout";
import { getOrderBoard, getVendorDashboardData, setVendorAvailability } from "../../api/vendor";
import { isSoundOn, notify, playTune, primeAlerts, setSoundOn } from "../../utils/vendorAlerts";
import {
  PUSH_REASON_TEXT,
  ensurePushSubscription,
  getPushSupport,
  hasLocalSubscription,
  sendTestPush,
  serverPushDevices,
  syncPushSubscription,
} from "../../utils/pushNotifications";
import { useNetworkStatus } from "./pickup/hooks/useNetworkStatus";
import { useAuth } from "../../utils/authContext";
import { useApiResource } from "../../utils/useApiResource";
import PickupMap from "./pickup/PickupMap";
import OrdersBoard from "./OrdersBoard";
import { buildScrapNameMap } from "./pickup/pickupFields";

const money = (value) => {
  const n = Number(value || 0);
  const abs = Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "-" : ""}₹${abs}`;
};

// Ledger balance is godown-centric: purchases from the vendor push it below
// zero (the godown owes the vendor), payments to the vendor push it up.
function balanceInfo(value) {
  const n = Number(value || 0);
  if (Math.abs(n) < 0.005) return { label: "Settled", amount: money(0), tone: "default" };
  if (n < 0) return { label: "Due to you", amount: money(Math.abs(n)), tone: "success" };
  return { label: "Advance received", amount: money(n), tone: "warn" };
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function StatTile({ icon, label, value, tone = "default" }) {
  return (
    <div className="gt-stat" data-tone={tone}>
      <span className="gt-stat__icon" aria-hidden="true">{icon}</span>
      <div className="min-w-0">
        <div className="gt-stat__value">{value}</div>
        <div className="gt-stat__label">{label}</div>
      </div>
    </div>
  );
}

function RatesView({ rates }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? rates.filter((r) => String(r.material_type || "").toLowerCase().includes(q)) : rates;
  }, [rates, query]);
  const { paginatedItems, paginationProps } = usePaginatedItems(filtered, { resetKey: query });

  return (
    <section className="gt-panel" aria-labelledby="rates-title">
      <header className="gt-panel__head">
        <div>
          <h2 id="rates-title" className="gt-panel__title">Your rates</h2>
          <p className="gt-muted">What the godown pays you per kg for each scrap type.</p>
        </div>
      </header>
      <div className="gt-search">
        <Search className="size-4" aria-hidden="true" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search scrap type"
          aria-label="Search scrap type"
          className="gt-search__input"
        />
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          icon={BadgePercent}
          title={rates.length ? "No match" : "No rates yet"}
          message={rates.length ? "Try a different name." : "Rates will appear here once they are set."}
        />
      ) : (
        <>
          <ul className="gt-rates">
            {paginatedItems.map((r) => (
              <li key={r.scrap_type_id} className="gt-rate">
                <span className="gt-rate__name">{r.material_type}</span>
                <span className="gt-rate__price">
                  {money(r.effective_rate)}
                  <small>/kg</small>
                </span>
              </li>
            ))}
          </ul>
          <CollectionPagination {...paginationProps} label="Vendor rates" />
        </>
      )}
    </section>
  );
}

function SaleView({ ledger, outstanding }) {
  // Newest first reads better on a phone; balance column keeps the running order.
  const ordered = useMemo(() => [...ledger].reverse(), [ledger]);
  const { paginatedItems, paginationProps } = usePaginatedItems(ordered);

  return (
    <section className="gt-panel" aria-labelledby="sale-title">
      <header className="gt-panel__head">
        <div>
          <h2 id="sale-title" className="gt-panel__title">Sale &amp; payments</h2>
          <p className="gt-muted">Your account with the godown.</p>
        </div>
        <div className="gt-balance" data-tone={balanceInfo(outstanding).tone}>
          <span className="gt-muted-label">{balanceInfo(outstanding).label}</span>
          <strong>{balanceInfo(outstanding).amount}</strong>
        </div>
      </header>

      {ledger.length === 0 ? (
        <EmptyState icon={BookOpen} title="No entries yet" message="Sales and payments will appear here." />
      ) : (
        <>
          <ul className="gt-ledger">
            {paginatedItems.map((row, idx) => {
              const isPayment = String(row.type).toLowerCase() === "payment";
              return (
                <li key={`${row.date}-${idx}`} className="gt-entry" data-kind={isPayment ? "payment" : "purchase"}>
                  <div className="gt-entry__top">
                    <span className="gt-pill" data-tone={isPayment ? "success" : "info"}>
                      {isPayment ? "Payment" : "Sale"}
                    </span>
                    <span className="gt-entry__date">{String(row.date || "").slice(0, 10)}</span>
                  </div>
                  {row.description ? <p className="gt-entry__desc">{row.description}</p> : null}
                  <div className="gt-entry__nums">
                    <div>
                      <span className="gt-muted-label">Amount</span>
                      <strong>{money(row.amount)}</strong>
                    </div>
                    <div>
                      <span className="gt-muted-label">{balanceInfo(row.balance).label}</span>
                      <strong>{balanceInfo(row.balance).amount}</strong>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <CollectionPagination {...paginationProps} label="Vendor ledger entries" />
        </>
      )}
    </section>
  );
}

// Sales, payments and rates in one place.
function AccountView({ ledger, outstanding, rates }) {
  const [view, setView] = useState("payments");
  return (
    <div className="gt-account">
      <div className="gt-seg gt-seg--2" role="group" aria-label="Account sections">
        <button type="button" aria-pressed={view === "payments"} onClick={() => setView("payments")}>
          <BookOpen className="size-4" aria-hidden="true" /> Sales &amp; payments
        </button>
        <button type="button" aria-pressed={view === "rates"} onClick={() => setView("rates")}>
          <BadgePercent className="size-4" aria-hidden="true" /> Your rates
        </button>
      </div>
      {view === "payments" ? <SaleView ledger={ledger} outstanding={outstanding} /> : <RatesView rates={rates} />}
    </div>
  );
}

function AlertSettings({ vendorId }) {
  const [sound, setSound] = useState(isSoundOn);
  const [support, setSupport] = useState(getPushSupport);
  const [registered, setRegistered] = useState(null); // null = checking
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const next = getPushSupport();
    setSupport(next);
    if (next !== "on") return setRegistered(false);
    const [local, server] = await Promise.all([hasLocalSubscription(), serverPushDevices()]);
    // Registered = this phone holds a subscription and the server knows a device for this vendor.
    setRegistered(local && (server.devices == null || server.devices > 0));
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const toggleSound = () => {
    const next = !sound;
    setSoundOn(next);
    setSound(next);
    if (next) playTune("request", { force: true });
  };

  const turnOn = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await ensurePushSubscription({ vendorId, prompt: true });
      if (res.enabled) toast.success("Notifications are on for this phone.");
      else toast.error(PUSH_REASON_TEXT[res.reason] || "Could not turn on notifications. Please try again.");
    } catch (e) {
      toast.error(`Could not turn on notifications: ${e?.message || "Please try again"}`);
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const sendTest = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await sendTestPush();
      if (!r?.enabled) toast.error("Notifications are not set up on the server yet.");
      else if (!r.devices) toast.error("This phone is not registered yet. Tap “Fix” first.");
      else if (r.sent) toast.success("Test sent. It should appear within a few seconds.");
      else toast.error("The notification could not be delivered. Tap “Fix” and try again.");
    } catch (e) {
      toast.error(`Could not send the test: ${e?.message || "Please try again"}`);
    } finally {
      setBusy(false);
    }
  };

  const status =
    support === "on"
      ? registered === null
        ? { text: "Checking…" }
        : registered
          ? { text: "On. You get new requests even when the app is closed.", ok: true }
          : { text: "Allowed, but this phone is not registered with the server yet.", fix: true }
      : support === "off"
        ? { text: "Not turned on. Turn on to get new requests even when the app is closed.", action: "Turn on" }
        : { text: PUSH_REASON_TEXT[support] || "Notifications are not available here." };

  return (
    <div className="gt-settings" aria-label="Alerts">
      <div className="gt-settings__row">
        <span className="gt-settings__icon" aria-hidden="true">{sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}</span>
        <div className="min-w-0 flex-1">
          <div className="gt-settings__title">Alert sound</div>
          <div className="gt-muted">A ringtone plays for new requests until you answer.</div>
        </div>
        <button type="button" className="gt-switch" role="switch" aria-checked={sound} onClick={toggleSound} aria-label="Alert sound">
          <i aria-hidden="true" />
        </button>
      </div>
      <div className="gt-settings__row">
        <span className="gt-settings__icon" aria-hidden="true"><Bell className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="gt-settings__title">Phone notifications</div>
          <div className="gt-muted" role="status">{status.text}</div>
        </div>
        {status.action || status.fix ? (
          <Button variant="outline" size="sm" onClick={turnOn} disabled={busy}>
            {busy ? "Please wait…" : status.fix ? "Fix" : status.action}
          </Button>
        ) : null}
      </div>
      <div className="gt-settings__buttons">
        <Button variant="outline" size="sm" onClick={() => playTune("request", { force: true })}>
          <Volume2 aria-hidden="true" /> Test sound
        </Button>
        {status.ok ? (
          <Button variant="outline" size="sm" onClick={sendTest} disabled={busy}>
            <Bell aria-hidden="true" /> Send test notification
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function ProfileView({ vendor, vendorProfile, vendorId, onLogout }) {
  const name = vendor.vendor_name || vendorProfile?.email || "Vendor";
  const rows = [
    { icon: <User className="size-4" />, label: "Type", value: vendor.vendor_type },
    { icon: <Mail className="size-4" />, label: "Email", value: vendorProfile?.email },
    { icon: <Phone className="size-4" />, label: "Phone", value: vendorProfile?.phone },
  ];

  return (
    <section className="gt-panel" aria-labelledby="profile-title">
      <div className="gt-profile">
        <div className="gt-avatar gt-avatar--lg" aria-hidden="true">{name.charAt(0).toUpperCase()}</div>
        <div className="min-w-0">
          <h2 id="profile-title" className="gt-panel__title">{name}</h2>
          <p className="gt-muted">Vendor account</p>
        </div>
      </div>
      <dl className="gt-profile__list">
        {rows.map((row) => (
          <div key={row.label} className="gt-profile__row">
            <dt>{row.icon} {row.label}</dt>
            <dd>{row.value || "—"}</dd>
          </div>
        ))}
      </dl>
      <AlertSettings vendorId={vendorId} />
      <Button variant="outline" className="gt-btn-lg gt-btn-danger-outline" onClick={onLogout}>
        <LogOut aria-hidden="true" /> Log out
      </Button>
    </section>
  );
}

export function VendorDashboard() {
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState("home");
  const [stats, setStats] = useState({ pending: 0, active: 0, doneToday: 0 });
  const [availabilityPending, setAvailabilityPending] = useState(false);
  // Bumped when the vendor takes an order from the board so Home reloads active pickups.
  const [pickupsReload, setPickupsReload] = useState(0);
  const [boardBadge, setBoardBadge] = useState(0);
  const { online } = useNetworkStatus();

  useEffect(() => {
    primeAlerts();
  }, []);
  const { data, loading, error, refetch } = useApiResource(getVendorDashboardData);

  const vendor = data?.vendor || null;
  const vendorProfile = data?.vendorProfile || null;
  const ledger = data?.ledger || [];
  const outstanding = Number(data?.outstanding || 0);
  const rates = data?.rates || [];
  const vendorId = vendor?.vendor_id || vendor?.id || vendorProfile?.vendor_id || null;
  const scrapNames = useMemo(() => buildScrapNameMap(rates), [rates]);

  const availabilityKey = vendorId ? `gtc:available:${vendorId}` : null;
  const [availableChoice, setAvailable] = useState(null);
  const storedAvailable =
    availabilityKey && typeof window !== "undefined" ? window.localStorage.getItem(availabilityKey) !== "0" : true;
  const available = availableChoice ?? storedAvailable;

  const onStatsChange = useCallback((next) => {
    setStats((prev) =>
      prev.pending === next.pending && prev.active === next.active && prev.doneToday === next.doneToday ? prev : next
    );
  }, []);

  const toggleAvailability = async () => {
    if (!vendorId || availabilityPending) return;
    const next = !available;
    setAvailabilityPending(true);
    try {
      await setVendorAvailability({ vendor_id: vendorId, available: next });
      setAvailable(next);
      try {
        window.localStorage.setItem(availabilityKey, next ? "1" : "0");
      } catch (_e) {}
      toast.success(next ? "You are online. New requests will reach you." : "You are offline. No new requests.");
    } catch (e) {
      toast.error(`Could not change status: ${e?.message || "Please try again"}`);
    } finally {
      setAvailabilityPending(false);
    }
  };

  // Keep phone notifications working: if the phone already allowed them, quietly
  // re-register with the server every time the app opens (the server may have lost
  // the registration, or the phone may have renewed it).
  const pushSyncedRef = useRef(null);
  useEffect(() => {
    if (!vendorId || pushSyncedRef.current === vendorId) return;
    pushSyncedRef.current = vendorId;
    syncPushSubscription(vendorId);
  }, [vendorId]);

  // Tell the dispatcher the saved choice when the app opens, so a vendor who
  // went offline yesterday is not offered pickups today until they go online.
  const syncedAvailabilityRef = useRef(null);
  useEffect(() => {
    if (!vendorId || syncedAvailabilityRef.current === vendorId) return;
    syncedAvailabilityRef.current = vendorId;
    setVendorAvailability({ vendor_id: vendorId, available }).catch(() => {});
  }, [vendorId, available]);

  const headerActions = (
    <Button variant="ghost" size="sm" onClick={logout} aria-label="Log out" className="gt-header-logout">
      <LogOut aria-hidden="true" /> <span className="gt-header-logout__text">Log out</span>
    </Button>
  );

  // Watch the open orders board in the background: badge new nearby orders and
  // tell the vendor when a customer picked someone else's offer.
  const boardSeenRef = useRef(null);
  const boardOfferStatusRef = useRef(new Map());
  useEffect(() => {
    if (!vendorId || !online) return undefined;
    let stopped = false;
    const check = async () => {
      try {
        const { posts } = await getOrderBoard({ vendor_id: vendorId });
        if (stopped) return;
        const first = boardSeenRef.current === null;
        const seen = boardSeenRef.current || new Set();
        let fresh = 0;
        for (const p of posts) {
          const near = p.distanceKm == null || p.distanceKm <= 20;
          if (!seen.has(p.id) && !first && near) fresh += 1;
          seen.add(p.id);
          const prev = boardOfferStatusRef.current.get(p.id);
          const now = p.myOffer?.status || null;
          if (prev === "pending" && now === "declined") {
            notify({ kind: "warn", title: "Your offer was not chosen", body: "The customer picked another offer.", tag: `declined-${p.id}` });
          }
          boardOfferStatusRef.current.set(p.id, now);
        }
        boardSeenRef.current = seen;
        if (fresh) {
          setBoardBadge((n) => n + fresh);
          notify({
            kind: "info",
            title: fresh === 1 ? "New open order nearby" : `${fresh} new open orders nearby`,
            body: "Open the Orders tab to take it or send your price.",
            tag: "board-new",
          });
        }
      } catch (_e) {
        // the next check retries
      }
    };
    check();
    const id = setInterval(check, 60000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [vendorId, online]);
  useEffect(() => {
    if (activeTab === "orders") setBoardBadge(0);
  }, [activeTab]);

  const showBadge = stats.pending > 0 && activeTab !== "home";
  const navigationItems = [
    {
      value: "home",
      label: "Home",
      accessibleLabel: showBadge ? "Home, new pickup request" : "Home",
      icon: (
        <div className="relative">
          <Home className="h-5 w-5" />
          {showBadge ? <span className="gt-nav-dot scrapco-pulse-glow" /> : null}
        </div>
      ),
    },
    {
      value: "orders",
      label: "Orders",
      accessibleLabel: boardBadge ? `Open orders, ${boardBadge} new` : "Open orders",
      icon: (
        <div className="relative">
          <Store className="h-5 w-5" />
          {boardBadge && activeTab !== "orders" ? <span className="gt-nav-dot scrapco-pulse-glow" /> : null}
        </div>
      ),
    },
    { value: "account", label: "Account", accessibleLabel: "Sales, payments and rates", icon: <BookOpen className="h-5 w-5" /> },
    { value: "profile", label: "Profile", icon: <User className="h-5 w-5" /> },
  ];

  if (loading && !data) {
    return (
      <RoleLayout role="vendor" headerActions={headerActions}>
        <LoadingState variant="spinner" label="Loading your portal" />
      </RoleLayout>
    );
  }

  if (error && !data) {
    return (
      <RoleLayout role="vendor" headerActions={headerActions}>
        <ErrorState error={error} onRetry={refetch} retrying={loading} />
      </RoleLayout>
    );
  }

  if (!vendor) {
    return (
      <RoleLayout role="vendor" headerActions={headerActions}>
        <EmptyState
          icon={User}
          title="Vendor details unavailable"
          message="Retry, or sign in again."
          action={<Button variant="outline" onClick={refetch}>Retry</Button>}
        />
      </RoleLayout>
    );
  }

  const displayName = vendor.vendor_name || vendorProfile?.email || "Vendor";

  return (
    <RoleLayout
      role="vendor"
      headerActions={headerActions}
      navItems={navigationItems}
      activeNav={activeTab}
      onNavigate={setActiveTab}
      sectionKey={`vendor:${activeTab}`}
    >
      <div className="gt-vendor">
        {/* Home stays mounted so requests, GPS and alerts keep working on every tab. */}
        <div hidden={activeTab !== "home"} className="gt-vendor__home">
          <section className="gt-hero" aria-label="Welcome">
            <div className="gt-hero__text">
              <p className="gt-hero__hello">{greeting()}</p>
              <h2 className="gt-hero__name">{displayName}</h2>
              <p className="gt-hero__sub" role="status" aria-live="polite">
                {!online
                  ? "No internet. Requests will arrive when you are back online."
                  : !available
                    ? "You are offline. Turn on to get pickup requests."
                    : stats.pending
                      ? "New request waiting. Reply within 2 minutes."
                      : stats.active
                        ? `${stats.active} pickup${stats.active > 1 ? "s" : ""} in progress.`
                        : "You are online. New requests will ring."}
              </p>
            </div>
            <button
              type="button"
              className="gt-online"
              role="switch"
              data-on={available ? "true" : "false"}
              onClick={toggleAvailability}
              disabled={availabilityPending}
              aria-checked={available}
              aria-label={available ? "Online. Tap to go offline" : "Offline. Tap to go online"}
            >
              <span className="gt-online__label">{available ? "Online" : "Offline"}</span>
              <i className="gt-online__track" aria-hidden="true"><i className="gt-online__knob" /></i>
            </button>
          </section>

          <div className="gt-stats gt-stats--compact" role="list" aria-label="Today at a glance">
            <div role="listitem">
              <StatTile icon={<Inbox className="size-5" />} label="New requests" value={stats.pending} tone={stats.pending ? "warn" : "default"} />
            </div>
            <div role="listitem">
              <StatTile icon={<Truck className="size-5" />} label="Active pickups" value={stats.active} tone={stats.active ? "brand" : "default"} />
            </div>
            <div role="listitem">
              <StatTile icon={<CheckCircle2 className="size-5" />} label="Done today" value={stats.doneToday} />
            </div>
            <div role="listitem">
              <StatTile icon={<Wallet className="size-5" />} label={balanceInfo(outstanding).label} value={balanceInfo(outstanding).amount} tone={balanceInfo(outstanding).tone} />
            </div>
          </div>

          {vendorId ? (
            <PickupMap
              vendorId={vendorId}
              available={available}
              active={activeTab === "home"}
              scrapNames={scrapNames}
              onStatsChange={onStatsChange}
              reloadKey={pickupsReload}
            />
          ) : null}
        </div>

        {activeTab === "orders" && vendorId ? (
          <OrdersBoard
            vendorId={vendorId}
            active={activeTab === "orders"}
            onTaken={() => {
              setPickupsReload((n) => n + 1);
              setActiveTab("home");
            }}
          />
        ) : null}
        {activeTab === "account" ? <AccountView ledger={ledger} outstanding={outstanding} rates={rates} /> : null}
        {activeTab === "profile" ? (
          <ProfileView vendor={vendor} vendorProfile={vendorProfile} vendorId={vendorId} onLogout={logout} />
        ) : null}
      </div>
    </RoleLayout>
  );
}
