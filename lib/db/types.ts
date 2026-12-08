import 'server-only';

import { ObjectId } from 'mongodb';
import { ApplicationStatus } from '@/lib/applications';

export type DbUser = {
  _id: ObjectId;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DbSession = {
  _id: ObjectId;
  token: string;
  userId: ObjectId;
  expiresAt: Date;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DbAccount = {
  _id: ObjectId;
  userId: ObjectId;
  accountId: string;
  providerId: string;
  password?: string;
  accessToken?: string | null;
  refreshToken?: string | null;
  idToken?: string | null;
  accessTokenExpiresAt?: Date | null;
  refreshTokenExpiresAt?: Date | null;
  scope?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DbVerification = {
  _id: ObjectId;
  identifier: string;
  value: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type DbProfile = {
  _id: ObjectId;
  userId: ObjectId;
  headline: string | null;
  location: string | null;
  websiteUrl: string | null;
  linkedinUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DbApplication = {
  _id: ObjectId;
  userId: ObjectId;
  company: string;
  role: string;
  appliedAt: Date;
  status: ApplicationStatus;
  statusChangedAt: Date;
  // Optional PRD-012 details; documents created before PRD-012 omit them.
  jobUrl?: string | null;
  location?: string | null;
  salary?: string | null;
  notes?: string | null;
  // PRD-013 follow-up date at UTC midnight; absent on documents created before PRD-013.
  followUpOn?: Date | null;
  createdAt: Date;
  updatedAt: Date;
};
