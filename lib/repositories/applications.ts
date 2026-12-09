import 'server-only';

import { ObjectId } from 'mongodb';
import { getApplicationsCollection } from '@/lib/db/collections';
import {
  ApplicationStatus,
  defaultFollowUpOn,
  nextFollowUpOn,
  startOfUtcDay,
} from '@/lib/applications';
import {
  APPLICATION_DETAIL_FIELDS,
  assertAppliedAtNotFuture,
  type ApplicationDetails,
} from '@/lib/validators/applications';

function toObjectId(id: string): ObjectId | null {
  try {
    if (!ObjectId.isValid(id)) return null;
    return new ObjectId(id);
  } catch {
    return null;
  }
}

export async function listApplications(userId: string) {
  const collection = await getApplicationsCollection();
  const uid = toObjectId(userId);
  if (!uid) return [];

  const docs = await collection
    .find({ userId: uid })
    .sort({ appliedAt: -1, _id: -1 })
    .toArray();

  return docs;
}

type NewApplication = {
  company: string;
  role: string;
  appliedAt: Date;
  status?: ApplicationStatus;
  followUpOn?: Date | null;
} & ApplicationDetails;

function toNewApplicationDoc(
  uid: ObjectId,
  data: NewApplication,
  now: Date,
  useStatusDefault: boolean,
) {
  assertAppliedAtNotFuture(data.appliedAt, now);
  const status = data.status || 'applied';
  return {
    userId: uid,
    company: data.company,
    role: data.role,
    appliedAt: data.appliedAt,
    status,
    statusChangedAt: data.appliedAt,
    jobUrl: data.jobUrl ?? null,
    location: data.location ?? null,
    salary: data.salary ?? null,
    notes: data.notes ?? null,
    followUpOn: data.followUpOn
      ? startOfUtcDay(data.followUpOn)
      : useStatusDefault
        ? defaultFollowUpOn(status, data.appliedAt)
        : null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function createApplication(userId: string, data: NewApplication) {
  const collection = await getApplicationsCollection();
  const uid = toObjectId(userId);
  if (!uid) throw new Error('Invalid user');

  const doc = toNewApplicationDoc(uid, data, new Date(), true);
  const result = await collection.insertOne(doc);
  return collection.findOne({ _id: result.insertedId, userId: uid });
}

// CSV import (PRD-016). Rows without a follow-up date get none, not the status default,
// so a backlog of old applications doesn't land in the digest as overdue (PRD-013's no back-fill rule).
export async function createApplications(userId: string, rows: NewApplication[]) {
  if (rows.length === 0) return 0;
  const collection = await getApplicationsCollection();
  const uid = toObjectId(userId);
  if (!uid) throw new Error('Invalid user');

  const now = new Date();
  const docs = rows.map((row) => toNewApplicationDoc(uid, row, now, false));
  const result = await collection.insertMany(docs);
  return result.insertedCount;
}

export async function updateApplication(
  userId: string,
  id: string,
  updates: Partial<{
    company: string;
    role: string;
    appliedAt: Date;
    status: ApplicationStatus;
    followUpOn: Date | null;
  }> &
    ApplicationDetails,
) {
  const collection = await getApplicationsCollection();
  const uid = toObjectId(userId);
  const oid = toObjectId(id);
  if (!uid || !oid) return null;

  const existing = await collection.findOne({ _id: oid, userId: uid });
  if (!existing) return null;

  const now = new Date();
  const set: Record<string, unknown> = { updatedAt: now };

  if (updates.company !== undefined) set.company = updates.company;
  if (updates.role !== undefined) set.role = updates.role;
  if (updates.appliedAt !== undefined) {
    assertAppliedAtNotFuture(updates.appliedAt, now);
    set.appliedAt = updates.appliedAt;
  }
  for (const field of APPLICATION_DETAIL_FIELDS) {
    if (updates[field] !== undefined) set[field] = updates[field];
  }
  if (updates.status !== undefined && updates.status !== existing.status) {
    set.status = updates.status;
    set.statusChangedAt = now;
  }
  const followUpOn = nextFollowUpOn({
    previousStatus: existing.status,
    status: updates.status,
    previous: existing.followUpOn ?? null,
    requested: updates.followUpOn && startOfUtcDay(updates.followUpOn),
    now,
  });
  if (followUpOn !== undefined) set.followUpOn = followUpOn;

  const updateDoc: { $set: Record<string, unknown> } = { $set: set };

  await collection.updateOne({ _id: oid, userId: uid }, updateDoc);
  const doc = await collection.findOne({ _id: oid, userId: uid });
  return doc;
}

export async function deleteApplication(userId: string, id: string) {
  const collection = await getApplicationsCollection();
  const uid = toObjectId(userId);
  const oid = toObjectId(id);
  if (!uid || !oid) return false;

  const result = await collection.deleteOne({ _id: oid, userId: uid });
  return result.deletedCount === 1;
}

// Cron-only (PRD-013 digest): every user's due follow-ups, oldest first per user.
// shortcut: unindexed scan on followUpOn; add a { followUpOn: 1 } index migration past ~50k applications.
export async function listDueFollowUpsForAllUsers(today: Date) {
  const collection = await getApplicationsCollection();
  return collection
    .find({ followUpOn: { $ne: null, $lte: today }, status: { $nin: ['rejected', 'withdrawn'] } })
    .sort({ userId: 1, followUpOn: 1 })
    .toArray();
}
