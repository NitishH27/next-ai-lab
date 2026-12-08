import { ObjectId } from 'mongodb';
import type { ProfileValues } from '../profile.ts';

export type StoredProfile = ProfileValues & {
  // PRD-013: absent means reminder emails are on.
  followUpEmails?: boolean;
  // PRD-013: UTC day ("YYYY-MM-DD") of the last follow-up digest.
  followUpDigestSentOn?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type ProfileCollection = {
  findOne(filter: { userId: ObjectId }): Promise<Record<string, unknown> | null>;
  updateOne(
    filter: { userId: ObjectId; [field: string]: unknown },
    update: {
      $set: Record<string, unknown>;
      $setOnInsert: Record<string, unknown>;
    },
    options: { upsert: boolean },
  ): Promise<unknown>;
};

function toObjectId(value: string): ObjectId | null {
  try {
    return ObjectId.isValid(value) ? new ObjectId(value) : null;
  } catch {
    return null;
  }
}

function isDuplicateKey(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 11000);
}

export async function readProfile(
  collection: ProfileCollection,
  userId: string,
): Promise<StoredProfile | null> {
  const uid = toObjectId(userId);
  if (!uid) return null;

  const doc = await collection.findOne({ userId: uid });
  return doc as StoredProfile | null;
}

export async function upsertProfile(
  collection: ProfileCollection,
  userId: string,
  values: ProfileValues,
  now = new Date(),
): Promise<StoredProfile | null> {
  const uid = toObjectId(userId);
  if (!uid) return null;

  const update = {
    $set: { ...values, updatedAt: now },
    $setOnInsert: { userId: uid, createdAt: now },
  };

  // A concurrent first save can lose the unique-index race; retry once so the
  // second attempt updates the row the other request inserted.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await collection.updateOne({ userId: uid }, update, { upsert: true });
      return readProfile(collection, userId);
    } catch (error) {
      if (attempt === 0 && isDuplicateKey(error)) continue;
      throw error;
    }
  }

  return null;
}

// Inserted only when a reminder write creates the profile, so the document
// still matches the PRD-009 shape that reads expect.
const EMPTY_PROFILE_VALUES: ProfileValues = {
  headline: null,
  location: null,
  websiteUrl: null,
  linkedinUrl: null,
};

export async function setFollowUpEmails(
  collection: ProfileCollection,
  userId: string,
  enabled: boolean,
  now = new Date(),
): Promise<boolean> {
  const uid = toObjectId(userId);
  if (!uid) return false;

  const update = {
    $set: { followUpEmails: enabled, updatedAt: now },
    $setOnInsert: { userId: uid, createdAt: now, ...EMPTY_PROFILE_VALUES },
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await collection.updateOne({ userId: uid }, update, { upsert: true });
      return true;
    } catch (error) {
      if (attempt === 0 && isDuplicateKey(error)) continue;
      throw error;
    }
  }

  return false;
}

/**
 * Records that today's follow-up digest is going out. Returns false when it was
 * already claimed for `day`: the filter misses, the upsert collides with the
 * unique userId index, and that duplicate key means "already sent".
 */
export async function claimFollowUpDigest(
  collection: ProfileCollection,
  userId: string,
  day: string,
  now = new Date(),
): Promise<boolean> {
  const uid = toObjectId(userId);
  if (!uid) return false;

  try {
    await collection.updateOne(
      { userId: uid, followUpDigestSentOn: { $ne: day } },
      {
        $set: { followUpDigestSentOn: day, updatedAt: now },
        $setOnInsert: { userId: uid, createdAt: now, ...EMPTY_PROFILE_VALUES },
      },
      { upsert: true },
    );
    return true;
  } catch (error) {
    if (isDuplicateKey(error)) return false;
    throw error;
  }
}
