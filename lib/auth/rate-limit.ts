import type { BetterAuthOptions } from "better-auth";

// Per IP and path. "database" keeps the counts in MongoDB so the limit holds across
// serverless instances; Better Auth's default "memory" store is per instance.
// shortcut: per-IP only, so a spread-out attack can still spend the email quota; add a per-email cap if that happens.
export const authRateLimit = {
  storage: "database",
  modelName: "rateLimit",
  customRules: {
    // Both send an email and share Resend's free daily quota with the digest.
    "/request-password-reset": { window: 60 * 60, max: 5 },
    "/send-verification-email": { window: 60 * 60, max: 5 },
    // Read-only and called on every page; skipping it saves a database write per check.
    "/get-session": false,
  },
} satisfies BetterAuthOptions["rateLimit"];
