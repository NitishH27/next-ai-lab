"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { isValidEmail } from "@/lib/auth";
import { authClient } from "@/lib/auth/client";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSent(false);

    if (!isValidEmail(email)) {
      setEmailError("Enter a valid email address.");
      return;
    }
    setEmailError(null);
    setIsSubmitting(true);

    try {
      const res = await authClient.requestPasswordReset({
        email: email.trim().toLowerCase(),
        redirectTo: "/reset-password",
      });

      // Same message for known and unknown emails; only a transport or rate-limit failure is surfaced.
      if (res?.error) {
        setFormError("Unable to send a reset link right now. Try again in a moment.");
        return;
      }

      setSent(true);
    } catch {
      setFormError("Unable to send a reset link right now. Try again in a moment.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <form className="auth-form" noValidate onSubmit={handleSubmit}>
        <div className="form-field">
          <label htmlFor="forgot-email">Email address</label>
          <input
            id="forgot-email"
            name="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "forgot-email-error" : undefined}
          />
          {emailError ? <p id="forgot-email-error" className="field-error" role="alert">{emailError}</p> : null}
        </div>
        {formError ? <p className="field-error" role="alert">{formError}</p> : null}
        {sent ? (
          <p className="field-success" role="status">
            If an account exists for that email, we&apos;ve sent a reset link.
          </p>
        ) : null}
        <button className="button button-primary" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Sending…" : "Send reset link"}
        </button>
      </form>
      <p className="auth-switch">Remembered it? <Link href="/login">Sign in</Link></p>
    </>
  );
}
