import 'server-only';

import { ObjectId } from 'mongodb';
import { getProfilesCollection } from '@/lib/db/collections';
import type { ProfileValues } from '@/lib/profile';
import {
  claimFollowUpDigest,
  readProfile,
  setFollowUpEmails,
  upsertProfile,
  type ProfileCollection,
  type StoredProfile,
} from './profiles-core';

export type { StoredProfile } from './profiles-core';

async function collection(): Promise<ProfileCollection> {
  return (await getProfilesCollection()) as unknown as ProfileCollection;
}

export async function getProfile(userId: string): Promise<StoredProfile | null> {
  return readProfile(await collection(), userId);
}

export async function saveProfile(
  userId: string,
  values: ProfileValues,
): Promise<StoredProfile | null> {
  return upsertProfile(await collection(), userId, values);
}

export async function setFollowUpEmailsEnabled(userId: string, enabled: boolean): Promise<boolean> {
  return setFollowUpEmails(await collection(), userId, enabled);
}

export async function claimFollowUpDigestFor(userId: string, day: string): Promise<boolean> {
  return claimFollowUpDigest(await collection(), userId, day);
}

// Cron-only (PRD-013): which of these users turned follow-up emails off.
export async function getFollowUpOptOuts(userIds: string[]): Promise<Set<string>> {
  const ids = userIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
  const profiles = await getProfilesCollection();
  const docs = await profiles
    .find({ userId: { $in: ids }, followUpEmails: false }, { projection: { userId: 1 } })
    .toArray();
  return new Set(docs.map((doc) => doc.userId.toHexString()));
}
