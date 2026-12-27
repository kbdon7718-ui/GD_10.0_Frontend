import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, HandCoins, RefreshCw, Search, SlidersHorizontal, Store, Tag, X } from "lucide-react";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { acceptBoardOrder, getOrderBoard, sendPriceOffer, withdrawPriceOffer } from "../../api/vendor";
import { itemArtUrl } from "../../utils/itemArt";
import { PhotoViewer } from "./pickup/PhotoStrip";
import {
  CATEGORY_LABELS,
  DISTANCES,
  POSTED,
  SHOW,
  SLOTS,
  SORTS,
  activeChips,
  applyFilters,
  clearAll,
  clearChip,
  countActive,
  loadFilters,
  sanitizeFilters,
  saveFilters,
} from "./ordersFilter";

const POLL_MS = 30000;
const NEW_MINUTES = 30;

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;

function itemsLine(items) {
  const parts = (items || []).map((it) => {
    const q = Number(it.quantity);
    if (!Number.isFinite(q) || q <= 0) return it.name;
    return it.unit === "unit" ? `${it.name} × ${q}` : `${it.name} ${q} kg`;
  });
  return parts.join(" · ") || "Scrap";
}

function minutesAgo(iso) {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? Math.max(0, Math.round((Date.now() - t) / 60000)) : null;
}

function timeAgo(iso) {
  const mins = minutesAgo(iso);
  if (mins == null) return "";
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

function distanceText(km) {
  if (km == null) return "Distance unknown";
  return km < 1 ? `${Math.round(km * 1000)} m away` : `${km.toLocaleString("en-IN", { maximumFractionDigits: 1 })} km away`;
}

const OFFER_STATUS = {
  pending: { label: "Waiting for the customer", tone: "warn" },
  declined: { label: "Not chosen", tone: "danger" },
  accepted: { label: "Accepted", tone: "success" },
};

/** The picture area of a post: swipeable photos, or big item pictures when there are none. */
function PostMedia({ post, onOpen }) {
  const [broken, setBroken] = useState(() => new Set());
  const [index, setIndex] = useState(0);
  const photos = (post.photos || []).filter((u) => !broken.has(u));
  const onScroll = (e) => {
    const el = e.currentTarget;
    if (el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  if (!photos.length) {
    const shown = (post.items || []).slice(0, 3);
    return (
      <div className="gt-feed__textmedia" data-cat={post.items?.[0]?.category || "other"} aria-hidden="true">
        <div className="gt-feed__art">
          {shown.map((it) => (
            <img key={it.name} src={itemArtUrl(it.name)} alt="" loading="lazy" decoding="async" />
          ))}
        </div>
        <span>No photos added</span>
      </div>
    );
  }

  return (
    <div className="gt-feed__media">
      <ul className="gt-feed__slides" onScroll={onScroll} aria-label="Photos from the customer">
        {photos.map((url, i) => (
          <li key={url}>
            <button type="button" onClick={() => onOpen(photos, i)} aria-label={`Open photo ${i + 1} of ${photos.length}`}>
              <img
                src={url}
                alt=""
                loading={i === 0 ? "eager" : "lazy"}
                decoding="async"
                onError={() => setBroken((prev) => new Set(prev).add(url))}
              />
            </button>
          </li>
        ))}
      </ul>
      {photos.length > 1 ? (
        <>
          <span className="gt-feed__counter" aria-hidden="true">{Math.min(index + 1, photos.length)}/{photos.length}</span>
          <span className="gt-feed__dots" aria-hidden="true">
            {photos.map((u, i) => (
              <i key={u} data-on={i === index ? "true" : "false"} />
            ))}
          </span>
        </>
      ) : null}
    </div>
  );
}

function Post({ post, busy, onAccept, onOffer, onWithdraw, onOpenPhoto }) {
  const mine = post.myOffer && post.myOffer.status !== "withdrawn" ? post.myOffer : null;
  const status = mine ? OFFER_STATUS[mine.status] : null;
  const fresh = (minutesAgo(post.createdAt) ?? 9999) <= NEW_MINUTES;
  const first = post.items?.[0]?.name;
  const line = itemsLine(post.items);
  const facts = [
    post.timeSlot ? `${post.timeSlot} pickup` : null,
    post.estimatedAmount ? `ScrapCo rate ≈ ${rupees(post.estimatedAmount)}` : null,
  ].filter(Boolean);

  return (
    <article className="gt-feed__post" aria-label={`Order: ${line}`}>
      <header className="gt-feed__head">
        <span className="gt-feed__avatar" data-new={fresh ? "true" : "false"}>
          <img src={itemArtUrl(first)} alt="" decoding="async" />
        </span>
        <div className="gt-feed__who">
          <strong>{post.area || "Pickup near you"}</strong>
          <span>
            {distanceText(post.distanceKm)} · {timeAgo(post.createdAt)}
          </span>
        </div>
        <span className="gt-feed__tag" data-searching={post.status === "searching" ? "true" : "false"}>
          {post.status === "searching" ? "Searching" : "No partner yet"}
        </span>
      </header>

      <PostMedia post={post} onOpen={onOpenPhoto} />

      <div className="gt-feed__price">
        <div>
          <span className="gt-feed__amount">{post.expectedAmount ? rupees(post.expectedAmount) : "Open to offers"}</span>
          {post.expectedAmount ? <span className="gt-feed__amount-note">customer asks</span> : null}
        </div>
        <span className="gt-feed__offers">
          {post.offersCount ? `${post.offersCount} offer${post.offersCount > 1 ? "s" : ""} so far` : "No offers yet"}
        </span>
      </div>

      <p className="gt-feed__caption">
        <b>{line}</b>
        {facts.length ? <span>{facts.join(" · ")}</span> : null}
      </p>

      {mine ? (
        <p className="gt-feed__mine">
          <HandCoins className="size-4" aria-hidden="true" />
          <span>
            Your offer <b>{rupees(mine.amount)}</b>
            {mine.note ? ` · “${mine.note}”` : ""}
          </span>
          <span className="gt-pill" data-tone={status?.tone}>{status?.label || mine.status}</span>
          {mine.status === "pending" ? (
            <button type="button" className="gt-link" disabled={busy} onClick={onWithdraw}>
              Withdraw
            </button>
          ) : null}
        </p>
      ) : null}

      <div className="gt-feed__buttons">
        <Button variant="outline" className="gt-btn-lg" disabled={busy} onClick={onOffer}>
          <Tag aria-hidden="true" /> {mine?.status === "pending" ? "Change offer" : "Make offer"}
        </Button>
        <Button className="gt-btn-lg gt-btn-success" disabled={busy} onClick={onAccept}>
          <CheckCircle2 aria-hidden="true" /> {post.expectedAmount ? `Accept at ${rupees(post.expectedAmount)}` : "Accept order"}
        </Button>
      </div>
    </article>
  );
}

function Chips({ label, options, value, onChange, multiple = false }) {
  const isOn = (v) => (multiple ? value.includes(v) : value === v);
  const toggle = (v) => {
    if (!multiple) return onChange(v);
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  };
  return (
    <fieldset className="gt-sheet__group">
      <legend>{label}</legend>
      <div className="gt-chip-row">
        {options.map((o) => (
          <button key={String(o.value)} type="button" className="gt-chip" aria-pressed={isOn(o.value)} onClick={() => toggle(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Every detail of an order can be filtered here. Changes apply when the vendor taps "Show". */
function FilterSheet({ open, posts, draft, setDraft, onApply, onClose }) {
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const matches = useMemo(() => applyFilters(posts, draft).length, [posts, draft]);

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? null : onClose())}>
      <DialogContent className="gt-sheet sm:max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Filter orders</DialogTitle>
          <DialogDescription className="sr-only">Choose what the open orders list should show.</DialogDescription>
        </DialogHeader>

        <div className="gt-sheet__body">
          <label className="gt-search">
            <span className="sr-only">Search item or area</span>
            <Search className="size-4" aria-hidden="true" />
            <Input
              value={draft.search}
              onChange={(e) => set({ search: e.target.value.slice(0, 60) })}
              placeholder="Search item or area"
              className="gt-search__input"
            />
          </label>

          <Chips label="Sort by" options={SORTS} value={draft.sort} onChange={(sort) => set({ sort })} />
          <Chips
            label="Distance"
            options={[{ value: 0, label: "Any" }, ...DISTANCES.map((km) => ({ value: km, label: `${km} km` }))]}
            value={draft.maxKm}
            onChange={(maxKm) => set({ maxKm })}
          />
          <Chips
            label="Scrap type"
            multiple
            options={Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }))}
            value={draft.categories}
            onChange={(categories) => set({ categories })}
          />
          <Chips
            label="Customer price"
            options={[
              { value: "any", label: "Any" },
              { value: "set", label: "Price set" },
              { value: "open", label: "Open to offers" },
            ]}
            value={draft.price}
            onChange={(price) => set({ price })}
          />
          <label className="gt-field">
            <span className="gt-sheet__legend">At least (₹)</span>
            <Input
              inputMode="numeric"
              value={draft.minAmount}
              onChange={(e) => set({ minAmount: e.target.value.replace(/\D/g, "").slice(0, 8) })}
              placeholder="Any amount"
              aria-label="Minimum amount in rupees"
            />
          </label>
          <Chips label="Pickup time" options={[{ value: "any", label: "Any" }, ...SLOTS]} value={draft.slot} onChange={(slot) => set({ slot })} />
          <Chips label="Posted" options={[{ value: "any", label: "Any time" }, ...POSTED]} value={draft.posted} onChange={(posted) => set({ posted })} />
          <Chips label="Show" options={SHOW} value={draft.show} onChange={(show) => set({ show })} />

          <div className="gt-sheet__switch">
            <span id="photos-only-label">Only orders with photos</span>
            <button
              type="button"
              className="gt-switch"
              role="switch"
              aria-checked={draft.photosOnly}
              aria-labelledby="photos-only-label"
              onClick={() => set({ photosOnly: !draft.photosOnly })}
            >
              <i aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="gt-sheet__foot">
          <Button type="button" variant="outline" onClick={() => setDraft(clearAll(draft))}>
            Reset
          </Button>
          <Button type="button" onClick={onApply}>
            {matches === 1 ? "Show 1 order" : `Show ${matches} orders`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Open orders as a feed of posts. Customer name, phone and full address are
 * shared only after the vendor gets the order.
 */
export default function OrdersBoard({ vendorId, active, onTaken }) {
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState(loadFilters);
  const [draft, setDraft] = useState(filters);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [viewer, setViewer] = useState(null); // { photos, index }
  const [busyId, setBusyId] = useState(null);
  const [confirmPost, setConfirmPost] = useState(null);
  const [offerPost, setOfferPost] = useState(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const topRef = useRef(null);

  const load = useCallback(async () => {
    if (!vendorId) return;
    setLoading(true);
    try {
      const data = await getOrderBoard({ vendor_id: vendorId });
      setPosts(data.posts);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [vendorId]);

  useEffect(() => {
    if (!active) return undefined;
    load();
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, [active, load]);

  // Back from another app (for example Google Maps): show fresh orders right away.
  useEffect(() => {
    if (!active) return undefined;
    const wake = () => {
      if (document.visibilityState !== "hidden") load();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [active, load]);

  const visible = useMemo(() => applyFilters(posts || [], filters), [posts, filters]);
  const chips = useMemo(() => activeChips(filters), [filters]);
  const sortLabel = SORTS.find((s) => s.value === filters.sort)?.label.toLowerCase();

  const updateFilters = (next) => {
    const clean = sanitizeFilters(next);
    setFilters(clean);
    saveFilters(clean);
  };
  const openSheet = () => {
    setDraft(filters);
    setSheetOpen(true);
  };
  const applyDraft = () => {
    updateFilters(draft);
    setSheetOpen(false);
    topRef.current?.scrollIntoView?.({ block: "start" });
  };

  const gone = (e) => e?.status === 409 || e?.status === 404;

  const takeOrder = async (post) => {
    setConfirmPost(null);
    setBusyId(post.id);
    try {
      await acceptBoardOrder({ vendor_id: vendorId, request_id: post.id });
      toast.success("The order is yours. Find it under Active pickups on Home.");
      setPosts((prev) => (prev || []).filter((p) => p.id !== post.id));
      onTaken?.(post.id);
    } catch (e) {
      toast.error(gone(e) ? "Another vendor took this order first." : e?.message || "Could not take this order.");
      load();
    } finally {
      setBusyId(null);
    }
  };

  const openOffer = (post) => {
    const mine = post.myOffer && post.myOffer.status === "pending" ? post.myOffer : null;
    setAmount(mine ? String(mine.amount) : post.expectedAmount ? String(post.expectedAmount) : post.estimatedAmount ? String(post.estimatedAmount) : "");
    setNote(mine?.note || "");
    setOfferPost(post);
  };

  const submitOffer = async (e) => {
    e.preventDefault();
    const post = offerPost;
    const value = Math.round(Number(amount));
    if (!post) return;
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Enter your price in rupees.");
      return;
    }
    setBusyId(post.id);
    try {
      await sendPriceOffer({ vendor_id: vendorId, request_id: post.id, amount: value, note: note.trim() || null });
      toast.success("Offer sent. The customer will choose.");
      setOfferPost(null);
      load();
    } catch (err) {
      toast.error(gone(err) ? "This order is no longer open." : err?.message || "Could not send your offer.");
      load();
    } finally {
      setBusyId(null);
    }
  };

  const withdraw = async (post) => {
    setBusyId(post.id);
    try {
      await withdrawPriceOffer({ vendor_id: vendorId, request_id: post.id });
      toast("Offer withdrawn.");
      load();
    } catch (e) {
      toast.error(e?.message || "Could not withdraw your offer.");
    } finally {
      setBusyId(null);
    }
  };

  const total = (posts || []).length;
  const subtitle =
    posts === null
      ? "Loading…"
      : `${visible.length} ${visible.length === 1 ? "order" : "orders"}${visible.length !== total ? ` of ${total}` : ""} · ${sortLabel} first`;

  return (
    <section className="gt-feed" aria-labelledby="board-title">
      <span ref={topRef} />
      <header className="gt-feed__bar">
        <div className="min-w-0 flex-1">
          <h2 id="board-title" className="gt-feed__title">Open orders</h2>
          <p className="gt-feed__sub" role="status">{subtitle}</p>
        </div>
        <button
          type="button"
          className="gt-filterbtn"
          onClick={openSheet}
          aria-label={chips.length ? `Filter orders, ${chips.length} active` : "Filter orders"}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" /> Filter
          {chips.length ? <b>{chips.length}</b> : null}
        </button>
        <button type="button" className="gt-icon-btn" onClick={load} disabled={loading} aria-label="Refresh open orders" title="Refresh">
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
        </button>
      </header>

      {chips.length ? (
        <ul className="gt-feed__chips" aria-label="Active filters">
          {chips.map((c) => (
            <li key={c.key}>
              <button type="button" onClick={() => updateFilters(clearChip(filters, c.key))} aria-label={`Remove filter ${c.label}`}>
                {c.label} <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="gt-link" onClick={() => updateFilters(clearAll(filters))}>
              Clear all
            </button>
          </li>
        </ul>
      ) : null}

      {posts === null && loading ? (
        <LoadingState variant="spinner" label="Loading open orders" />
      ) : error && posts === null ? (
        <ErrorState error={error} onRetry={load} retrying={loading} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Store}
          title={total ? "No orders match your filters" : "No open orders"}
          message={total ? "Try removing a filter to see more orders." : "New orders that no one takes will appear here."}
          action={total ? <Button variant="outline" onClick={() => updateFilters(clearAll(filters))}>Clear filters</Button> : undefined}
        />
      ) : (
        <div className="gt-feed__list">
          {visible.map((post) => (
            <Post
              key={post.id}
              post={post}
              busy={busyId === post.id}
              onAccept={() => setConfirmPost(post)}
              onOffer={() => openOffer(post)}
              onWithdraw={() => withdraw(post)}
              onOpenPhoto={(photos, index) => setViewer({ photos, index })}
            />
          ))}
        </div>
      )}

      <FilterSheet open={sheetOpen} posts={posts || []} draft={draft} setDraft={setDraft} onApply={applyDraft} onClose={() => setSheetOpen(false)} />

      <PhotoViewer
        photos={viewer?.photos}
        index={viewer ? viewer.index : null}
        onIndexChange={(index) => setViewer((v) => (v ? { ...v, index } : v))}
        onClose={() => setViewer(null)}
        label="Customer photos"
      />

      <Dialog open={Boolean(confirmPost)} onOpenChange={(v) => (v ? null : setConfirmPost(null))}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Take this order?</DialogTitle>
            <DialogDescription>
              {confirmPost?.expectedAmount
                ? `You agree to the customer's price of ${rupees(confirmPost.expectedAmount)}. `
                : "You pay by your rates after weighing. "}
              The customer's address and phone number appear in your active pickups.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmPost(null)}>
              Not now
            </Button>
            <Button type="button" className="gt-btn-success" onClick={() => confirmPost && takeOrder(confirmPost)}>
              <CheckCircle2 aria-hidden="true" /> Take order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(offerPost)} onOpenChange={(v) => (v ? null : setOfferPost(null))}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submitOffer} className="gt-offer-form">
            <DialogHeader>
              <DialogTitle>Offer your price</DialogTitle>
              <DialogDescription>
                {offerPost ? itemsLine(offerPost.items) : ""}
                {offerPost?.expectedAmount ? ` · Customer asks ${rupees(offerPost.expectedAmount)}` : ""}
              </DialogDescription>
            </DialogHeader>
            <label className="gt-field">
              <span className="gt-muted-label">Your price (₹)</span>
              <Input
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, "").slice(0, 8))}
                placeholder="e.g. 850"
                aria-label="Your price in rupees"
                autoFocus
              />
            </label>
            <label className="gt-field">
              <span className="gt-muted-label">Note for the customer (optional)</span>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 300))}
                placeholder="e.g. I can come today by 5 PM"
                rows={3}
              />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOfferPost(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!offerPost || busyId === offerPost?.id}>
                <HandCoins aria-hidden="true" /> Send offer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
