import 'server-only';

import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { sendEmailBatch } from '@/lib/auth/email';
import { env } from '@/lib/env';
import { runFollowUpDigest } from '@/lib/follow-up-digest';
import { listDueFollowUpsForAllUsers } from '@/lib/repositories/applications';
import { claimFollowUpDigestFor, getFollowUpOptOuts } from '@/lib/repositories/profiles';
import { getUserContacts } from '@/lib/repositories/users';

function isAuthorized(request: Request): boolean {
  const secret = env.CRON_SECRET;
  if (!secret) return false;

  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Vercel Cron calls this once a day (see vercel.json) with the CRON_SECRET bearer token.
export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runFollowUpDigest({
      listDue: async (today) =>
        (await listDueFollowUpsForAllUsers(today)).map((doc) => ({
          userId: doc.userId.toHexString(),
          company: doc.company,
          role: doc.role,
          followUpOn: doc.followUpOn as Date,
        })),
      getRecipients: getUserContacts,
      getOptedOut: getFollowUpOptOuts,
      claim: claimFollowUpDigestFor,
      sendBatch: sendEmailBatch,
      appUrl: env.BETTER_AUTH_URL,
      secret: env.BETTER_AUTH_SECRET,
    });

    console.info('[follow-ups] Digest run finished.', result);
    return NextResponse.json(result);
  } catch (error) {
    const status =
      error && typeof error === 'object' && 'status' in error ? ` (status ${String(error.status)})` : '';
    console.error(`[follow-ups] Digest run failed${status}.`);
    return NextResponse.json({ error: 'Digest run failed' }, { status: 500 });
  }
}
