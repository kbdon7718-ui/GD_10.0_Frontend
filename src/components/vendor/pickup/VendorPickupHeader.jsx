import React from "react";
import { Radio, WifiOff } from "lucide-react";

function statusCopy({ mode, online, available }) {
  if (!online) return { title: "You are offline", sub: "Connect to the internet to get requests.", tone: "danger" };
  if (!available) return { title: "You are not receiving requests", sub: "Switch to Online on top to get new requests.", tone: "muted" };
  if (mode === "offer") return { title: "New request waiting", sub: "Review it and accept or reject.", tone: "brand" };
  if (mode === "assigned") return { title: "Pickup in progress", sub: "Start the trip and complete it after collecting.", tone: "brand" };
  return { title: "Looking for requests nearby", sub: "Keep this screen open. We will alert you.", tone: "live" };
}

/** Slim live-status strip shown above the map. */
export default function VendorPickupHeader({ mode, online, available = true, activeCount = 0, pendingCount = 0 }) {
  const copy = statusCopy({ mode, online, available });

  return (
    <div className="gt-status" data-tone={copy.tone} role="status" aria-live="polite">
      <span className="gt-status__icon" aria-hidden="true">
        {online ? <Radio className="size-4" /> : <WifiOff className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="gt-status__title">{copy.title}</div>
        <div className="gt-status__sub">{copy.sub}</div>
      </div>
      {Number(pendingCount) > 0 ? <span className="gt-pill gt-pill--warn">{Number(pendingCount)} new</span> : null}
      {Number(activeCount) > 0 ? <span className="gt-pill gt-pill--brand">{Number(activeCount)} active</span> : null}
    </div>
  );
}
