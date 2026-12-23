import { CheckCircle2, MapPin, Package, Scale, User } from "lucide-react";

import { Button } from "../../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog";
import {
  SCRAP_FALLBACK,
  formatWeight,
  getAddress,
  getCustomer,
  getEstimatedQty,
  getScrapLabel,
} from "./pickupFields";

/**
 * Confirmation step for "pickup completed". Replaces the browser confirm()
 * prompt with a summary of what is being closed, a clear primary action and a
 * success state once the backend accepted it.
 */
export default function CompletePickupDialog({
  pickup,
  scrapNames,
  addressFallback,
  pending,
  done,
  online,
  onConfirm,
  onCancel,
}) {
  const open = Boolean(pickup);
  const customer = getCustomer(pickup);
  const scrap = getScrapLabel(pickup, scrapNames) || SCRAP_FALLBACK;
  const qty = getEstimatedQty(pickup);
  const address = getAddress(pickup) || String(addressFallback || "").trim();

  return (
    <Dialog open={open} onOpenChange={(v) => (!v && !pending ? onCancel?.() : null)}>
      <DialogContent className="gt-offer gt-complete p-0 sm:max-w-md">
        <div className="gt-offer__body">
          {done ? (
            <div className="gt-complete__done" role="status">
              <div className="scrapco-pop gt-complete__done-icon">
                <CheckCircle2 className="size-12" aria-hidden="true" />
              </div>
              <DialogTitle className="gt-offer__title">Pickup completed</DialogTitle>
              <DialogDescription className="gt-offer__sub">
                Saved to your history. Great work!
              </DialogDescription>
            </div>
          ) : (
            <>
              <DialogHeader className="gt-offer__head text-left">
                <DialogTitle className="gt-offer__title">Complete this pickup?</DialogTitle>
                <DialogDescription className="gt-offer__sub">
                  Confirm only after you have collected the scrap from the customer.
                </DialogDescription>
              </DialogHeader>

              <div className="gt-summary">
                <div className="gt-summary__row">
                  <User className="size-4" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="gt-muted-label">Customer</div>
                    <div className="gt-summary__value">{customer.display}</div>
                  </div>
                </div>
                <div className="gt-summary__row">
                  <Package className="size-4" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="gt-muted-label">Scrap</div>
                    <div className="gt-summary__value">{scrap}</div>
                  </div>
                </div>
                <div className="gt-summary__row">
                  <Scale className="size-4" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="gt-muted-label">Estimated weight</div>
                    <div className="gt-summary__value">{formatWeight(qty)}</div>
                  </div>
                </div>
                {address ? (
                  <div className="gt-summary__row">
                    <MapPin className="size-4" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="gt-muted-label">Address</div>
                      <div className="gt-summary__value">{address}</div>
                    </div>
                  </div>
                ) : null}
              </div>

              {!online ? (
                <div className="gt-alert gt-alert--danger" role="alert">You are offline. Connect to complete.</div>
              ) : null}
            </>
          )}
        </div>

        {done ? null : (
          <div className="gt-offer__actions">
            <Button variant="outline" className="gt-btn-lg" disabled={pending} onClick={onCancel}>
              Not yet
            </Button>
            <Button className="gt-btn-lg gt-btn-success" disabled={pending || !online} onClick={onConfirm}>
              <CheckCircle2 aria-hidden="true" /> {pending ? "Saving…" : "Yes, completed"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
