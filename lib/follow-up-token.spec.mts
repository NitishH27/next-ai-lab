import assert from "node:assert/strict";
import test from "node:test";
import {
  followUpUnsubscribeUrl,
  signFollowUpUnsubscribe,
  verifyFollowUpUnsubscribe,
} from "./follow-up-token.ts";

const secret = "test-secret";
const userId = "66f0c1b2e4b0a1c2d3e4f501";

test("an unsubscribe signature verifies only for its own user and secret", () => {
  const signature = signFollowUpUnsubscribe(userId, secret);

  assert.equal(verifyFollowUpUnsubscribe(userId, signature, secret), true);
  assert.equal(verifyFollowUpUnsubscribe("66f0c1b2e4b0a1c2d3e4f502", signature, secret), false);
  assert.equal(verifyFollowUpUnsubscribe(userId, signature, "other-secret"), false);
  assert.equal(verifyFollowUpUnsubscribe(userId, `${signature}x`, secret), false);
  assert.equal(verifyFollowUpUnsubscribe(userId, "", secret), false);
  assert.equal(verifyFollowUpUnsubscribe("", signature, secret), false);
});

test("the unsubscribe URL carries the user and a valid signature", () => {
  const url = new URL(followUpUnsubscribeUrl("https://app.example.com", userId, secret));

  assert.equal(url.pathname, "/unsubscribe");
  assert.equal(url.searchParams.get("u"), userId);
  assert.equal(verifyFollowUpUnsubscribe(userId, url.searchParams.get("s") ?? "", secret), true);
});
