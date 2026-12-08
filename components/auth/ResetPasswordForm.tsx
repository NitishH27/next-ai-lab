"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import PasswordField from "@/components/auth/PasswordField";
import { validatePasswordReset, type FieldErrors } from "@/lib/auth";
import { authClient } from "@/lib/auth/client";

const INVALID_LINK = "This reset link is invalid or has expired.";

export default function ResetPasswordForm({ token }: { token: string | null }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [linkInvalid, setLinkInvalid] = useState(!token);
  const [done, setDone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationErrors = validatePasswordReset(password, confirmPassword);
    setErrors(validationErrors);

    if (!token || Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authClient.resetPassword({ newPassword: password, token });
      if (res?.error) {
        setLinkInvalid(true);
        return;
      }
      setDone(true);
    } catch {
      setLinkInvalid(true);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (done) {
    return (
      <>
        <p className="field-success" role="status">
          Your password has been reset. Sign in with your new password.
        </p>
        <p className="auth-switch"><Link href="/login">Go to sign in</Link></p>
      </>
    );
  }

  if (linkInvalid) {
    return (
      <>
        <p className="field-error" role="alert">{INVALID_LINK}</p>
        <p className="auth-switch"><Link href="/forgot-password">Request a new link</Link></p>
      </>
    );
  }

  return (
    <>
      <form className="auth-form" noValidate onSubmit={handleSubmit}>
        <PasswordField
          id="reset-password"
          label="New password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          autoComplete="new-password"
        />
        <PasswordField
          id="reset-confirm-password"
          label="Confirm new password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          error={errors.confirmPassword}
          autoComplete="new-password"
        />
        <button className="button button-primary" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : "Reset password"}
        </button>
      </form>
      <p className="auth-switch">Remembered it? <Link href="/login">Sign in</Link></p>
    </>
  );
}
