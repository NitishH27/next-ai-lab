import { startOfUtcDay } from "./applications.ts";
import { followUpDigestEmailContent, type EmailContent } from "./auth/email-templates.ts";
import { followUpUnsubscribeUrl } from "./follow-up-token.ts";

const DAY_MS = 86_400_000;

// shortcut: Resend's free tier allows about 100 emails a day across every email
// the app sends; keep headroom for verification and reset emails. Raise this
// when the email plan changes.
export const FOLLOW_UP_DIGEST_DAILY_LIMIT = 80;

export type DueFollowUpRow = {
  userId: string;
  company: string;
  role: string;
  followUpOn: Date;
};

export type FollowUpDigestDeps = {
  listDue: (today: Date) => Promise<DueFollowUpRow[]>;
  getRecipients: (userIds: string[]) => Promise<Map<string, { email: string; name?: string | null }>>;
  getOptedOut: (userIds: string[]) => Promise<Set<string>>;
  /** Marks the user's digest as sent for `day`; false when it was already sent. */
  claim: (userId: string, day: string) => Promise<boolean>;
  sendBatch: (messages: { to: string; content: EmailContent }[]) => Promise<boolean>;
  appUrl: string;
  secret: string;
  limit?: number;
};

export type FollowUpDigestResult = {
  usersDue: number;
  queued: number;
  skippedOptedOut: number;
  skippedAlreadySent: number;
  skippedOverLimit: number;
  sent: boolean;
};

export async function runFollowUpDigest(
  deps: FollowUpDigestDeps,
  now: Date = new Date(),
): Promise<FollowUpDigestResult> {
  const today = startOfUtcDay(now);
  const day = today.toISOString().slice(0, 10);
  const limit = deps.limit ?? FOLLOW_UP_DIGEST_DAILY_LIMIT;

  const byUser = new Map<string, DueFollowUpRow[]>();
  for (const row of await deps.listDue(today)) {
    const rows = byUser.get(row.userId) ?? [];
    rows.push(row);
    byUser.set(row.userId, rows);
  }

  const userIds = [...byUser.keys()];
  const [recipients, optedOut] = await Promise.all([
    deps.getRecipients(userIds),
    deps.getOptedOut(userIds),
  ]);

  const result: FollowUpDigestResult = {
    usersDue: userIds.length,
    queued: 0,
    skippedOptedOut: 0,
    skippedAlreadySent: 0,
    skippedOverLimit: 0,
    sent: false,
  };
  const messages: { to: string; content: EmailContent }[] = [];

  for (const [userId, rows] of byUser) {
    const recipient = recipients.get(userId);
    if (!recipient) continue;

    if (optedOut.has(userId)) {
      result.skippedOptedOut += 1;
      continue;
    }

    if (messages.length >= limit) {
      result.skippedOverLimit += 1;
      continue;
    }

    // Claim before sending so a rerun the same day never sends twice.
    if (!(await deps.claim(userId, day))) {
      result.skippedAlreadySent += 1;
      continue;
    }

    messages.push({
      to: recipient.email,
      content: followUpDigestEmailContent({
        name: recipient.name,
        items: rows
          .map((row) => ({
            company: row.company,
            role: row.role,
            daysOverdue: Math.round((today.getTime() - row.followUpOn.getTime()) / DAY_MS),
          }))
          .toSorted((a, b) => b.daysOverdue - a.daysOverdue),
        appUrl: deps.appUrl,
        unsubscribeUrl: followUpUnsubscribeUrl(deps.appUrl, userId, deps.secret),
      }),
    });
  }

  result.queued = messages.length;
  if (messages.length > 0) {
    result.sent = await deps.sendBatch(messages);
  }

  return result;
}
