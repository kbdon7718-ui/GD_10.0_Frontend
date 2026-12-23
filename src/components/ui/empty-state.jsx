import * as React from "react";
import { Inbox } from "lucide-react";

import { cn } from "./utils";
import { Card, CardContent } from "./card";

/**
 * EmptyState — shared presentational component for the "no records" data state.
 *
 * Renders a section-specific message with an optional icon and an optional
 * call-to-action (e.g. an "Add" button). Used when a Business_Section fetch
 * succeeds but returns no rows (design "Empty states", Req 3.6).
 *
 * Accessibility: wrapped in role="status" so assistive tech announces the empty
 * result; the icon is decorative (aria-hidden).
 *
 * @param {object} props
 * @param {string} [props.title="Nothing here yet"] - Primary heading.
 * @param {string} [props.message] - Secondary descriptive text.
 * @param {React.ComponentType} [props.icon=Inbox] - lucide-react icon component.
 * @param {React.ReactNode} [props.action] - Optional CTA node (e.g. a Button).
 * @param {string} [props.className]
 */
function EmptyState({
  title = "Nothing here yet",
  message,
  icon: Icon = Inbox,
  action,
  className,
  ...props
}) {
  return (
    <Card
      role="status"
      aria-live="polite"
      data-slot="empty-state"
      className={cn("border-dashed shadow-none", className)}
      {...props}
    >
      <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
        {Icon ? (
          <Icon
            className="size-10 text-muted-foreground/60"
            aria-hidden="true"
          />
        ) : null}
        <div className="space-y-1">
          <p className="font-medium">{title}</p>
          {message ? (
            <p className="text-sm text-muted-foreground">{message}</p>
          ) : null}
        </div>
        {action ? <div className="mt-1">{action}</div> : null}
      </CardContent>
    </Card>
  );
}

export { EmptyState };
