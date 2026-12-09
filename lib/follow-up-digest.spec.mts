import assert from "node:assert/strict";
import test from "node:test";
import type { EmailContent } from "./auth/email-templates.ts";
import { runFollowUpDigest, type DueFollowUpRow, type FollowUpDigestDeps } from "./follow-up-digest.ts";

const NOW = new Date("2026-12-08T03:30:00.000Z");
const utc = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function setup(rows: DueFollowUpRow[], options: { optedOut?: string[]; limit?: number } = {}) {
  const claimed = new Set<string>();
  const sentBatches: { to: string; content: EmailContent }[][] = [];

  const deps: FollowUpDigestDeps = {
    listDue: async () => rows,
    getRecipients: async (userIds) =>
      new Map(userIds.filter((id) => id !== "ghost").map((id) => [id, { email: `${id}@example.com`, name: id }])),
    getOptedOut: async () => new Set(options.optedOut ?? []),
    claim: async (userId, day) => {
      const key = `${userId}:${day}`;
      if (claimed.has(key)) return false;
      claimed.add(key);
      return true;
    },
    sendBatch: async (messages) => {
      sentBatches.push(messages);
      return true;
    },
    appUrl: "https://app.example.com",
    secret: "test-secret",
    limit: options.limit,
  };

  return { deps, sentBatches };
}

const row = (userId: string, company: string, day: string): DueFollowUpRow => ({
  userId,
  company,
  role: "Engineer",
  followUpOn: utc(day),
});

test("one digest per user, most overdue first, in a single batch", async () => {
  const { deps, sentBatches } = setup([
    row("ana", "Acme", "2026-12-08"),
    row("ana", "Beta", "2026-12-01"),
    row("ben", "Cobalt", "2026-12-07"),
  ]);

  const result = await runFollowUpDigest(deps, NOW);

  assert.equal(result.usersDue, 2);
  assert.equal(result.queued, 2);
  assert.equal(result.sent, true);
  assert.equal(sentBatches.length, 1);

  const ana = sentBatches[0].find((message) => message.to === "ana@example.com");
  assert.ok(ana);
  assert.equal(ana.content.subject, "2 follow-ups are due on JobFlowAI");
  assert.ok(ana.content.text.indexOf("Beta") < ana.content.text.indexOf("Acme"));
  assert.match(ana.content.text, /Beta — Engineer \(7 days overdue\)/);
  assert.match(ana.content.text, /Acme — Engineer \(due today\)/);
  assert.match(ana.content.text, /\/unsubscribe\?u=ana&s=/);
});

test("a second run on the same day sends nothing", async () => {
  const { deps, sentBatches } = setup([row("ana", "Acme", "2026-12-08")]);

  await runFollowUpDigest(deps, NOW);
  const second = await runFollowUpDigest(deps, new Date("2026-12-08T22:00:00.000Z"));

  assert.equal(second.skippedAlreadySent, 1);
  assert.equal(second.queued, 0);
  assert.equal(sentBatches.length, 1);
});

test("opted-out users, unknown users, and users over the limit get nothing", async () => {
  const { deps, sentBatches } = setup(
    [
      row("ana", "Acme", "2026-12-08"),
      row("ben", "Beta", "2026-12-08"),
      row("cat", "Cobalt", "2026-12-08"),
      row("ghost", "Delta", "2026-12-08"),
    ],
    { optedOut: ["ben"], limit: 1 },
  );

  const result = await runFollowUpDigest(deps, NOW);

  assert.equal(result.skippedOptedOut, 1);
  assert.equal(result.skippedOverLimit, 1);
  assert.deepEqual(
    sentBatches[0].map((message) => message.to),
    ["ana@example.com"],
  );
});

test("nothing due means no send call at all", async () => {
  const { deps, sentBatches } = setup([]);

  const result = await runFollowUpDigest(deps, NOW);

  assert.equal(result.usersDue, 0);
  assert.equal(result.sent, false);
  assert.equal(sentBatches.length, 0);
});
