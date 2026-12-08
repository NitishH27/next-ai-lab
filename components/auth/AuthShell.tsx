import Link from "next/link";
import type { ReactNode } from "react";

const headings = {
  login: {
    title: "Sign in to JobFlow",
    description: "Pick up where you left off and keep every opportunity moving.",
  },
  signup: {
    title: "Create your JobFlow account",
    description: "Track applications and next steps in one calm workspace.",
  },
  forgot: {
    title: "Reset your password",
    description: "Enter your account email and we'll send you a reset link.",
  },
  reset: {
    title: "Choose a new password",
    description: "Use at least 8 characters. You'll sign in again on every device.",
  },
  unsubscribe: {
    title: "Follow-up reminder emails",
    description: "Daily emails about applications that are due for a follow-up.",
  },
};

type AuthShellProps = {
  children: ReactNode;
  variant: keyof typeof headings;
};

export default function AuthShell({ children, variant }: AuthShellProps) {
  const heading = headings[variant];

  return (
    <main className="auth-page">
      <div className="auth-panel">
        <Link className="auth-wordmark" href="/" aria-label="JobFlow home">
          <span className="auth-wordmark-dot" aria-hidden="true" />
          JobFlow
        </Link>
        <div className="auth-form-heading">
          <h1>{heading.title}</h1>
          <p>{heading.description}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
