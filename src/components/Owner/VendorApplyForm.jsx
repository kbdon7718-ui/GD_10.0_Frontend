import React, { useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, Phone, Store, Truck, User } from "lucide-react";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { applyAsVendor } from "../../api/partner";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CITIES = ["Narnaul", "Singhana", "Gorakhpur"];

const WORK_TYPES = [
  { value: "kabadiwala", title: "Scrap shop / godown", text: "I run a kabadi shop or store scrap at a fixed place.", icon: Store },
  { value: "feriwala", title: "Door-to-door collector", text: "I go house to house on a cart, cycle or vehicle.", icon: Truck },
];

const localPhone = (value) => {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};

function FieldError({ children }) {
  return children ? <p className="gt-field__error" role="alert">{children}</p> : null;
}

/** "Thanks for applying" screen shown right after a successful application. */
export function VendorApplyThanks({ email, onDone }) {
  return (
    <div className="gt-apply-done" role="status">
      <span className="gt-apply-done__icon" aria-hidden="true"><CheckCircle2 /></span>
      <h1 className="gt-login__title">Thanks for applying!</h1>
      <p className="gt-muted">
        Your application has been sent to the ScrapCo team for approval. This usually takes less than a day.
      </p>
      <p className="gt-muted">
        We will e-mail <strong>{email}</strong> as soon as your account is approved. Then sign in with this email and
        your password.
      </p>
      <Button className="gt-btn-lg w-full" onClick={onDone}>Back to sign in</Button>
    </div>
  );
}

/**
 * New vendor sign-up. Asks only for what staff need to approve someone and what
 * the pickup flow uses: name, mobile, email + password, how they work and where.
 */
export function VendorApplyForm({ onApplied, onBack }) {
  const [form, setForm] = useState({
    full_name: "",
    business_name: "",
    phone: "",
    email: "",
    password: "",
    vendor_type: "",
    city: "",
    other_city: "",
    area: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e?.target ? e.target.value : e }));

  function validate() {
    const next = {};
    if (form.full_name.trim().length < 2) next.full_name = "Enter your full name.";
    if (!/^[6-9]\d{9}$/.test(localPhone(form.phone))) next.phone = "Enter a valid 10-digit mobile number.";
    if (!EMAIL_PATTERN.test(form.email.trim())) next.email = "Enter a valid email address.";
    if (form.password.length < 8) next.password = "Use at least 8 characters.";
    if (!form.vendor_type) next.vendor_type = "Choose how you work.";
    const city = form.city === "other" ? form.other_city.trim() : form.city;
    if (!city || city.length < 2) next.city = "Choose your city.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(e) {
    e.preventDefault();
    if (submitting) return;
    setServerError("");
    if (!validate()) return;
    setSubmitting(true);
    try {
      const email = form.email.trim().toLowerCase();
      await applyAsVendor({
        full_name: form.full_name.trim(),
        business_name: form.business_name.trim() || undefined,
        phone: localPhone(form.phone),
        email,
        password: form.password,
        vendor_type: form.vendor_type,
        city: form.city === "other" ? form.other_city.trim() : form.city,
        area: form.area.trim() || undefined,
      });
      onApplied?.(email);
    } catch (err) {
      setServerError(err?.message || "Could not send your application. Check your internet and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="gt-form" onSubmit={submit} noValidate>
      <button type="button" className="gt-back" onClick={onBack}>
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to sign in
      </button>

      <header className="gt-login__head">
        <h1 className="gt-login__title">Become a ScrapCo vendor</h1>
        <p className="gt-muted">Get pickup requests from customers near you. Takes 1 minute; our team approves it.</p>
      </header>

      {serverError ? (
        <div className="gt-alert gt-alert--danger" role="alert">
          <AlertCircle className="size-4" aria-hidden="true" /> {serverError}
        </div>
      ) : null}

      <div className="gt-field">
        <Label htmlFor="apply-name">Full name</Label>
        <div className="gt-input">
          <User className="gt-input__icon" aria-hidden="true" />
          <Input id="apply-name" autoComplete="name" value={form.full_name} onChange={set("full_name")} placeholder="As on your ID" aria-invalid={Boolean(errors.full_name)} />
        </div>
        <FieldError>{errors.full_name}</FieldError>
      </div>

      <div className="gt-field">
        <Label htmlFor="apply-phone">Mobile number</Label>
        <div className="gt-input">
          <Phone className="gt-input__icon" aria-hidden="true" />
          <Input id="apply-phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14} value={form.phone} onChange={set("phone")} placeholder="10-digit mobile number" aria-invalid={Boolean(errors.phone)} />
        </div>
        <FieldError>{errors.phone}</FieldError>
      </div>

      <div className="gt-field">
        <Label htmlFor="apply-email">Email address</Label>
        <div className="gt-input">
          <Mail className="gt-input__icon" aria-hidden="true" />
          <Input id="apply-email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={form.email} onChange={set("email")} placeholder="name@gmail.com" aria-invalid={Boolean(errors.email)} />
        </div>
        <FieldError>{errors.email}</FieldError>
      </div>

      <div className="gt-field">
        <Label htmlFor="apply-password">Create a password</Label>
        <div className="gt-input">
          <Lock className="gt-input__icon" aria-hidden="true" />
          <Input id="apply-password" type={showPassword ? "text" : "password"} autoComplete="new-password" value={form.password} onChange={set("password")} placeholder="At least 8 characters" aria-invalid={Boolean(errors.password)} />
          <button type="button" className="gt-input__toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <FieldError>{errors.password}</FieldError>
      </div>

      <fieldset className="gt-field">
        <legend className="gt-field__legend">How do you work?</legend>
        <div className="gt-choice-grid">
          {WORK_TYPES.map(({ value, title, text, icon: Icon }) => (
            <button key={value} type="button" className="gt-choice" aria-pressed={form.vendor_type === value} onClick={() => set("vendor_type")(value)}>
              <Icon className="size-5" aria-hidden="true" />
              <span className="gt-choice__title">{title}</span>
              <span className="gt-choice__text">{text}</span>
            </button>
          ))}
        </div>
        <FieldError>{errors.vendor_type}</FieldError>
      </fieldset>

      <div className="gt-field">
        <Label htmlFor="apply-business">Shop or business name <span className="gt-muted">(optional)</span></Label>
        <Input id="apply-business" autoComplete="organization" value={form.business_name} onChange={set("business_name")} placeholder="e.g. Sharma Scrap Traders" />
      </div>

      <fieldset className="gt-field">
        <legend className="gt-field__legend">Where do you work?</legend>
        <div className="gt-chip-row">
          {[...CITIES, "other"].map((c) => (
            <button key={c} type="button" className="gt-chip" aria-pressed={form.city === c} onClick={() => set("city")(c)}>
              {c === "other" ? "Other city" : c}
            </button>
          ))}
        </div>
        {form.city === "other" ? (
          <Input className="mt-2" value={form.other_city} onChange={set("other_city")} placeholder="Your city" aria-label="Your city" />
        ) : null}
        <FieldError>{errors.city}</FieldError>
        <Input className="mt-2" value={form.area} onChange={set("area")} placeholder="Area / locality (optional)" aria-label="Area or locality" />
      </fieldset>

      <Button type="submit" className="gt-btn-lg gt-btn-hero w-full" disabled={submitting}>
        {submitting ? <><Loader2 className="animate-spin" aria-hidden="true" /> Sending…</> : "Submit application"}
      </Button>
      <p className="gt-form__hint">We only use these details to verify you and send you pickups.</p>
    </form>
  );
}
