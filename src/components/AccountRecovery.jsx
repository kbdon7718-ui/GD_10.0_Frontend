import { useState } from "react";

import { BrandMark } from "./BrandMark";
import { Button } from "./ui/button";
import { useAuth } from "../utils/authContext";

/**
 * Shown when the vendor is signed in but their account details could not be
 * read yet (usually no internet for a moment after the phone woke up). The app
 * keeps retrying by itself; this screen only gives a manual way out.
 */
export function AccountRecovery() {
  const { refreshRole, logout } = useAuth();
  const [busy, setBusy] = useState(false);

  const retry = async () => {
    setBusy(true);
    try {
      await refreshRole();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-auth-shell gt-splash bg-muted" role="alert">
      <BrandMark size="lg" />
      <div className="gt-splash__text">
        <h1 className="gt-splash__title">Could not open your account</h1>
        <p className="gt-muted">Check your internet connection. We keep trying in the background.</p>
      </div>
      <div className="gt-splash__actions">
        <Button onClick={retry} disabled={busy}>
          {busy ? "Trying…" : "Try again"}
        </Button>
        <Button variant="outline" onClick={logout}>
          Log out
        </Button>
      </div>
    </div>
  );
}
