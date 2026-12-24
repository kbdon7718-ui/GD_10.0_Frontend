import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock3, HandCoins, MapPin, Package, RefreshCw, Store, Tag } from "lucide-react";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { acceptBoardOrder, getOrderBoard, sendPriceOffer, withdrawPriceOffer } from "../../api/vendor";
import PhotoStrip from "./pickup/PhotoStrip";

const POLL_MS = 30000;
const NEAR_KM = 20;

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;

function itemsLine(items) {
  const parts = (items || []).map((it) => {
    const q = Number(it.quantity);
    if (!Number.isFinite(q) || q <= 0) return it.name;
    return it.unit === "unit" ? `${it.name} × ${q}` : `${it.name} ${q} kg`;
  });
  return parts.join(" · ") || "Scrap";
}

function timeAgo(iso) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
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
  pending: { label: "Waiting for customer", tone: "warn" },
  declined: { label: "Not chosen", tone: "danger" },
  accepted: { label: "Accepted", tone: "success" },
};

function PostCard({ post, busy, onAccept, onOffer, onWithdraw }) {
  const mine = post.myOffer && post.myOffer.status !== "withdrawn" ? post.myOffer : null;
  const status = mine ? OFFER_STATUS[mine.status] : null;
  const acceptLabel = post.expectedAmount ? `Accept at ${rupees(post.expectedAmount)}` : "Accept order";

  return (
    <article className="gt-post">
      <header className="gt-post__top">
        <span className="gt-pill" data-tone={post.status === "searching" ? "info" : "warn"}>
          {post.status === "searching" ? "Searching" : "No partner yet"}
        </span>
        <span className="gt-post__meta">
          <Clock3 className="size-3.5" aria-hidden="true" /> {timeAgo(post.createdAt)}
        </span>
        <span className="gt-post__meta gt-post__dist">
          <MapPin className="size-3.5" aria-hidden="true" /> {distanceText(post.distanceKm)}
        </span>
      </header>

      <h3 className="gt-post__title">
        <Package className="size-4" aria-hidden="true" /> {itemsLine(post.items)}
      </h3>
      <p className="gt-post__sub">
        {post.area || "Area shared after you get the order"}
        {post.timeSlot ? ` · ${post.timeSlot}` : ""}
      </p>

      <PhotoStrip photos={post.photos} size="sm" />

      <dl className="gt-post__prices">
        <div>
          <dt>Customer asks</dt>
          <dd>{post.expectedAmount ? rupees(post.expectedAmount) : "Open to offers"}</dd>
        </div>
        <div>
          <dt>At ScrapCo rates</dt>
          <dd>{post.estimatedAmount ? `≈ ${rupees(post.estimatedAmount)}` : "—"}</dd>
        </div>
        <div>
          <dt>Offers</dt>
          <dd>{post.offersCount || 0}</dd>
        </div>
      </dl>

      {mine ? (
        <div className="gt-post__mine" data-tone={status?.tone || "default"}>
          <HandCoins className="size-4" aria-hidden="true" />
          <span>
            Your offer <strong>{rupees(mine.amount)}</strong>
            {mine.note ? ` · “${mine.note}”` : ""}
          </span>
          <span className="gt-pill" data-tone={status?.tone}>{status?.label || mine.status}</span>
          {mine.status === "pending" ? (
            <button type="button" className="gt-link" disabled={busy} onClick={onWithdraw}>
              Withdraw
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="gt-post__actions">
        <Button variant="outline" className="gt-btn-lg" disabled={busy} onClick={onOffer}>
          <Tag aria-hidden="true" /> {mine?.status === "pending" ? "Change offer" : "Make offer"}
        </Button>
        <Button className="gt-btn-lg gt-btn-success" disabled={busy} onClick={onAccept}>
          <CheckCircle2 aria-hidden="true" /> {acceptLabel}
        </Button>
      </div>
    </article>
  );
}

/**
 * Open orders board: every order nobody has taken yet, like posts. Customer
 * name, phone and full address are shared only after the vendor gets the order.
 */
export default function OrdersBoard({ vendorId, active, onTaken }) {
  const [posts, setPosts] = useState(null);
  const [radiusKm, setRadiusKm] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("all");
  const [busyId, setBusyId] = useState(null);
  const [confirmPost, setConfirmPost] = useState(null);
  const [offerPost, setOfferPost] = useState(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    if (!vendorId) return;
    setLoading(true);
    try {
      const data = await getOrderBoard({ vendor_id: vendorId });
      setPosts(data.posts);
      setRadiusKm(data.radiusKm);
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

  const visible = useMemo(() => {
    const list = posts || [];
    if (filter === "near") return list.filter((p) => p.distanceKm != null && p.distanceKm <= NEAR_KM);
    if (filter === "mine") return list.filter((p) => p.myOffer && p.myOffer.status !== "withdrawn");
    return list;
  }, [posts, filter]);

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

  const counts = {
    all: (posts || []).length,
    near: (posts || []).filter((p) => p.distanceKm != null && p.distanceKm <= NEAR_KM).length,
    mine: (posts || []).filter((p) => p.myOffer && p.myOffer.status !== "withdrawn").length,
  };

  return (
    <section className="gt-panel" aria-labelledby="board-title">
      <header className="gt-panel__head gt-panel__head--tight">
        <div className="min-w-0">
          <h2 id="board-title" className="gt-panel__title">Open orders</h2>
          <p className="gt-muted">
            Orders no one has taken yet{radiusKm ? `, within ${radiusKm.toLocaleString("en-IN")} km` : ""}. Take one, or offer
            your price.
          </p>
        </div>
        <button
          type="button"
          className="gt-icon-btn"
          onClick={load}
          disabled={loading}
          aria-label="Refresh open orders"
          title="Refresh"
        >
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
        </button>
      </header>

      <div className="gt-chip-row" role="group" aria-label="Filter orders">
        {[
          { key: "all", label: "All" },
          { key: "near", label: `Within ${NEAR_KM} km` },
          { key: "mine", label: "My offers" },
        ].map((f) => (
          <button key={f.key} type="button" className="gt-chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
            {f.label} ({counts[f.key]})
          </button>
        ))}
      </div>

      {posts === null && loading ? (
        <LoadingState variant="spinner" label="Loading open orders" />
      ) : error && posts === null ? (
        <ErrorState error={error} onRetry={load} retrying={loading} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Store}
          title={filter === "mine" ? "No offers yet" : "No open orders"}
          message={
            filter === "mine"
              ? "Offers you send appear here until the customer decides."
              : "New orders that no one takes will appear here."
          }
        />
      ) : (
        <ul className="gt-posts">
          {visible.map((post) => (
            <li key={post.id}>
              <PostCard
                post={post}
                busy={busyId === post.id}
                onAccept={() => setConfirmPost(post)}
                onOffer={() => openOffer(post)}
                onWithdraw={() => withdraw(post)}
              />
            </li>
          ))}
        </ul>
      )}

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
