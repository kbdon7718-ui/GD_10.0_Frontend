import React, { useState } from "react";
import { toast } from "sonner";
import { AlertCircle, BookOpen, Eye, EyeOff, Loader2, Lock, LogIn, Mail, MapPin, Smartphone, UserPlus } from "lucide-react";
import { VendorApplyForm, VendorApplyThanks } from "./VendorApplyForm";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { BrandMark } from "../BrandMark";
import { ThemeToggle } from "../ThemeToggle";
import { useAuth } from "../../utils/authContext";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const POINTS = [
  { icon: BookOpen, text: "Stock, cash book, labour and payments in one ledger" },
  { icon: MapPin, text: "Live pickup requests on a map for field vendors" },
  { icon: Smartphone, text: "Works on any phone, tablet or computer" },
];

export function Login({ expectedRole = null, onSwitchMode }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState("signin"); // signin | apply | applied
  const [appliedAs, setAppliedAs] = useState("");
  const { login } = useAuth();

  const isAdminMode = expectedRole === "admin";
  const trimmedEmail = email.trim();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError("Enter a valid email address, for example name@gmail.com.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const result = await login(trimmedEmail, password, { expectedRole });
      if (!result?.ok) {
        setError(result?.error || "Sign in failed. Check your details and try again.");
        return;
      }
      localStorage.removeItem("scrapco_login_target");
      toast.success("Signed in");
    } catch (_error) {
      setError("Could not sign in. Check your internet connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-auth-shell gt-split bg-muted text-foreground">
      <aside className="gt-split__brand">
        <BrandMark size="md" />
        <div className="gt-split__pitch">
          <h2 className="gt-split__title">Scrap business management, in one place.</h2>
          <p className="gt-split__lead">
            Track stock, payments and pickups for your godown, collectors and vendors.
          </p>
          <ul className="gt-split__points">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text}>
                <Icon aria-hidden="true" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="gt-split__foot">Powered by ScrapCo</p>
      </aside>

      <main className="gt-split__form">
        <div className="gt-split__tools">
          <ThemeToggle />
        </div>

        <div className="gt-login">
          <div className="gt-login__card">
            {view === "apply" ? (
              <VendorApplyForm
                onBack={() => setView("signin")}
                onApplied={(appliedEmail) => {
                  setAppliedAs(appliedEmail);
                  setEmail(appliedEmail);
                  setView("applied");
                }}
              />
            ) : view === "applied" ? (
              <VendorApplyThanks email={appliedAs} onDone={() => setView("signin")} />
            ) : (
            <>
            <header className="gt-login__head">
              <h1 className="gt-login__title">{isAdminMode ? "Admin sign in" : "Sign in"}</h1>
              <p className="gt-muted">
                {isAdminMode
                  ? "Use your administrator email and password."
                  : "Use the email address and password for your account."}
              </p>
            </header>

            <form onSubmit={handleSubmit} className="gt-form" noValidate>
              {error ? (
                <div className="gt-alert gt-alert--danger" role="alert">
                  <AlertCircle className="size-4" aria-hidden="true" /> {error}
                </div>
              ) : null}

              <div className="gt-field">
                <Label htmlFor="email">Email address</Label>
                <div className="gt-input">
                  <Mail className="gt-input__icon" aria-hidden="true" />
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="name@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    disabled={submitting}
                    required
                  />
                </div>
              </div>

              <div className="gt-field">
                <Label htmlFor="password">Password</Label>
                <div className="gt-input">
                  <Lock className="gt-input__icon" aria-hidden="true" />
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    disabled={submitting}
                    required
                  />
                  <button
                    type="button"
                    className="gt-input__toggle"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" className="gt-btn-lg gt-btn-hero w-full" disabled={submitting || !trimmedEmail || !password}>
                {submitting ? (
                  <>
                    <Loader2 className="animate-spin" aria-hidden="true" /> Signing in…
                  </>
                ) : (
                  <>
                    <LogIn aria-hidden="true" /> Sign in
                  </>
                )}
              </Button>

              <p className="gt-form__hint">Forgot your password? Ask your administrator to reset it.</p>
            </form>

            {!isAdminMode ? (
              <div className="gt-signup-cta">
                <span className="gt-muted">New vendor?</span>
                <Button type="button" variant="outline" className="gt-btn-lg w-full" onClick={() => setView("apply")}>
                  <UserPlus aria-hidden="true" /> Create a vendor account
                </Button>
              </div>
            ) : null}

            {typeof onSwitchMode === "function" ? (
              <button type="button" className="gt-login__switch" onClick={onSwitchMode}>
                {isAdminMode ? "Back to standard sign in" : "Administrator sign in"}
              </button>
            ) : null}
            </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
