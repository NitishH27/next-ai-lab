import { createHmac, timingSafeEqual } from "node:crypto";

// The purpose prefix keeps this signature from authorizing anything except
// turning off follow-up emails for one user.
const PURPOSE = "follow-up-emails-off";

export function signFollowUpUnsubscribe(userId: string, secret: string): string {
  return createHmac("sha256", secret).update(`${PURPOSE}:${userId}`).digest("base64url");
}

export function verifyFollowUpUnsubscribe(
  userId: string,
  signature: string,
  secret: string,
): boolean {
  if (!userId || !signature || !secret) {
    return false;
  }

  const expected = Buffer.from(signFollowUpUnsubscribe(userId, secret));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function followUpUnsubscribeUrl(appUrl: string, userId: string, secret: string): string {
  const url = new URL("/unsubscribe", appUrl);
  url.searchParams.set("u", userId);
  url.searchParams.set("s", signFollowUpUnsubscribe(userId, secret));
  return url.toString();
}
