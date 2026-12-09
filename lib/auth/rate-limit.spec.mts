import assert from "node:assert/strict";
import test from "node:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { authRateLimit } from "./rate-limit.ts";

// Runs the real Better Auth limiter with our rules over an in-memory database.
function createAuth() {
  return betterAuth({
    database: memoryAdapter({ user: [], session: [], account: [], verification: [], rateLimit: [] }),
    secret: "k3Jq9vLw2Zp8Xr5Tn7Bm4Hc6Fd1Gs0Ya",
    baseURL: "http://localhost:3000",
    logger: { disabled: true },
    emailAndPassword: { enabled: true, sendResetPassword: async () => {} },
    rateLimit: { ...authRateLimit, enabled: true },
  });
}

function call(auth: ReturnType<typeof createAuth>, path: string, ip: string, body?: unknown) {
  return auth.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", "x-forwarded-for": ip, origin: "http://localhost:3000" },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
}

test("password reset requests are capped at 5 per IP per hour", async () => {
  const auth = createAuth();
  const statuses: number[] = [];
  for (let i = 0; i < 6; i += 1) {
    const response = await call(auth, "/request-password-reset", "203.0.113.9", { email: "a@example.com" });
    statuses.push(response.status);
    if (response.status === 429) {
      assert.equal(response.headers.get("x-retry-after"), "3600");
    }
  }
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);

  // Another IP has its own bucket.
  const other = await call(auth, "/request-password-reset", "198.51.100.7", { email: "a@example.com" });
  assert.equal(other.status, 200);
});

test("session checks are never rate limited", async () => {
  const auth = createAuth();
  for (let i = 0; i < 105; i += 1) {
    const response = await call(auth, "/get-session", "203.0.113.9");
    assert.notEqual(response.status, 429, `request ${i + 1} was limited`);
  }
});
