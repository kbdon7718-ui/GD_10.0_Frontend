import * as React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

import { cn } from "./utils";
import { Card, CardContent } from "./card";
import { Button } from "./button";

/**
 * ErrorState — shared presentational component for the "error" data state.
 *
 * Renders the normalized error message (from an `ApiError`) plus a Retry action
 * that re-invokes the failed fetch. Pairs with `useApiResource` whose `refetch`
 * is typically passed as `onRetry` (design "Retry-capable states", Req 14.2;
 * "Normalized errors", Req 3.5).
 *
 * Accessibility: wrapped in role="alert" + aria-live="assertive" so the failure
 * is announced immediately; the icon is decorative (aria-hidden).
 *
 * @param {object} props
 * @param {string|Error} [props.error] - Message string or Error/ApiError instance.
 * @param {string} [props.title="Something went wrong"] - Primary heading.
 * @param {() => void} [props.onRetry] - Retry handler; button hidden when absent.
 * @param {string} [props.retryLabel="Retry"] - Retry button label.
 * @param {boolean} [props.retrying=false] - Disables/animates the button while retrying.
 * @param {string} [props.className]
 */
function ErrorState({
  error,
  title = "Something went wrong",
  onRetry,
  retryLabel = "Retry",
  retrying = false,
  className,
  ...props
}) {
  const message =
    typeof error === "string"
      ? error
      : error && typeof error.message === "string"
        ? error.message
        : "An unexpected error occurred.";

  return (
    <Card
      role="alert"
      aria-live="assertive"
      data-slot="error-state"
      className={cn("border-destructive/40 shadow-none", className)}
      {...props}
    >
      <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
        <AlertCircle
          className="size-10 text-destructive"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">{message}</p>
        </div>
        {typeof onRetry === "function" ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            disabled={retrying}
            aria-label={retryLabel}
            className="mt-1"
          >
            <RefreshCw
              className={cn("size-4", retrying && "animate-spin")}
              aria-hidden="true"
            />
            {retryLabel}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

export { ErrorState };
