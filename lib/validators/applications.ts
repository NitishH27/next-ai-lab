import { z } from "zod";
import type { ApplicationStatus } from "@/lib/applications";
import { optionalText, parseHttpUrl } from "./profile.ts";

export const APPLICATION_STATUSES = [
  "applied",
  "screening",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
] as const satisfies readonly ApplicationStatus[];

export const applicationStatusSchema = z.enum(APPLICATION_STATUSES, {
  error: "Status is invalid.",
});

const companySchema = z
  .string()
  .trim()
  .min(1, "Company is required.")
  .max(200, "Company must be 200 characters or fewer.");

const roleSchema = z
  .string()
  .trim()
  .min(1, "Role is required.")
  .max(200, "Role must be 200 characters or fewer.");

const appliedAtSchema = z.coerce.date({
  error: "Applied date must be a valid date.",
});

export const APPLICATION_DETAIL_FIELDS = ["jobUrl", "location", "salary", "notes"] as const;

export type ApplicationDetails = Partial<
  Record<(typeof APPLICATION_DETAIL_FIELDS)[number], string | null>
>;

// Optional details: trimmed, empty -> null, and null accepted so a field can be cleared.
const detailSchemas = {
  jobUrl: optionalText(2048, "Job URL must be 2048 characters or fewer.")
    .refine((value) => value === null || parseHttpUrl(value) !== null, {
      message: "Enter a full http:// or https:// URL.",
    })
    .nullish(),
  location: optionalText(200, "Location must be 200 characters or fewer.").nullish(),
  salary: optionalText(100, "Salary must be 100 characters or fewer.").nullish(),
  notes: optionalText(2000, "Notes must be 2000 characters or fewer.").nullish(),
};

// Any date, past or future; null clears it. Omitted on create means "use the status default".
const followUpOnSchema = z.coerce
  .date({ error: "Follow-up date must be a valid date." })
  .nullish();

export const createApplicationSchema = z.object({
  company: companySchema,
  role: roleSchema,
  appliedAt: appliedAtSchema,
  status: applicationStatusSchema.optional().default("applied"),
  followUpOn: followUpOnSchema,
  ...detailSchemas,
});

export const updateApplicationSchema = z
  .object({
    company: companySchema.optional(),
    role: roleSchema.optional(),
    appliedAt: appliedAtSchema.optional(),
    status: applicationStatusSchema.optional(),
    followUpOn: followUpOnSchema,
    ...detailSchemas,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided.",
  });

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;

export class ApplicationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApplicationValidationError";
  }
}

export function assertAppliedAtNotFuture(date: Date, now = new Date()): void {
  if (Number.isNaN(date.getTime())) {
    throw new ApplicationValidationError("appliedAt must be a valid date.");
  }

  if (date.getTime() > now.getTime()) {
    throw new ApplicationValidationError("appliedAt cannot be in the future.");
  }
}
