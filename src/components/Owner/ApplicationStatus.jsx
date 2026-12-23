import React, { useCallback, useEffect, useState } from "react";
import { Clock3, LogOut, RefreshCw, XCircle } from "lucide-react";

import { Button } from "../ui/button";
import { BrandMark } from "../BrandMark";
import { ThemeToggle } from "../ThemeToggle";
import { getMyApplication } from "../../api/partner";
import { useAuth } from "../../utils/authContext";

function formatDate(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Shown to a signed-in vendor applicant who is not approved yet (pending or
 * rejected). Once staff approve, the next sign-in opens the vendor portal.
 */
export function ApplicationStatus() {
  const { logout } = useAuth();
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const app = await getMyApplication();
      setApplication(app);
      // Approved meanwhile: reload so the app opens the vendor portal.
      if (app?.status === "approved") window.location.reload();
    } catch (_e) {
      // keep the last state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rejected = application?.status === "rejected";

  return (
    <div className="app-auth-shell gt-split bg-muted text-foreground">
      <main className="gt-split__form" style={{ gridColumn: "1 / -1" }}>
        <div className="gt-split__tools" style={{ justifyContent: "space-between" }}>
          <BrandMark size="sm" />
          <ThemeToggle />
        </div>
        <div className="gt-login">
          <div className="gt-login__card gt-apply-done" role="status">
            <span className={`gt-apply-done__icon ${rejected ? "gt-apply-done__icon--danger" : "gt-apply-done__icon--wait"}`} aria-hidden="true">
              {rejected ? <XCircle /> : <Clock3 />}
            </span>
            {rejected ? (
              <>
                <h1 className="gt-login__title">Application not approved</h1>
                <p className="gt-muted">We are sorry, the ScrapCo team could not approve your vendor application.</p>
                {application?.rejection_reason ? (
                  <div className="gt-alert gt-alert--warn">Reason: {application.rejection_reason}</div>
                ) : null}
                <p className="gt-muted">If you think this is a mistake, reply to the email we sent you.</p>
              </>
            ) : (
              <>
                <h1 className="gt-login__title">Thanks for applying!</h1>
                <p className="gt-muted">
                  Your application{application?.created_at ? ` from ${formatDate(application.created_at)}` : ""} is waiting for
                  approval by the ScrapCo team. This usually takes less than a day.
                </p>
                <p className="gt-muted">
                  We will email {application?.email ? <strong>{application.email}</strong> : "you"} as soon as it is approved.
                </p>
              </>
            )}
            <div className="gt-apply-done__actions">
              {!rejected ? (
                <Button variant="outline" className="gt-btn-lg" onClick={load} disabled={loading}>
                  <RefreshCw className={loading ? "animate-spin" : ""} aria-hidden="true" /> Check status
                </Button>
              ) : null}
              <Button variant="outline" className="gt-btn-lg" onClick={logout}>
                <LogOut aria-hidden="true" /> Sign out
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
