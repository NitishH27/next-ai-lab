import 'server-only';

import { ObjectId } from 'mongodb';
import { getUsersCollection } from '@/lib/db/collections';

// Cron-only (PRD-013): email and name for each user id, read from Better Auth's users.
export async function getUserContacts(
  userIds: string[],
): Promise<Map<string, { email: string; name?: string | null }>> {
  const ids = userIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
  const users = await getUsersCollection();
  const docs = await users
    .find({ _id: { $in: ids } }, { projection: { email: 1, name: 1 } })
    .toArray();

  return new Map(
    docs.map((doc) => [
      (doc._id as ObjectId).toHexString(),
      { email: String(doc.email), name: (doc.name as string | null | undefined) ?? null },
    ]),
  );
}
