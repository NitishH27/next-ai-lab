"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth/config";
import {
  createApplication,
  createApplications,
  deleteApplication,
  listApplications,
  updateApplication,
} from "@/lib/repositories/applications";
import {
  IMPORT_MAX_BYTES,
  MAX_APPLICATIONS_PER_USER,
  applicationKey,
  dropDuplicateRows,
  parseApplicationsCsv,
} from "@/lib/applications-csv";
import {
  APPLICATION_DETAIL_FIELDS,
  createApplicationSchema,
  updateApplicationSchema,
  type ApplicationDetails,
} from "@/lib/validators/applications";
import { ApplicationStatus } from "@/lib/applications";

function toDateOnly(dateString: string): Date {
  // Parse date as UTC midnight for the date string (YYYY-MM-DD)
  return new Date(dateString + "T00:00:00.000Z");
}

export async function createApplicationAction(data: {
  company: string;
  role: string;
  appliedAt: string;
  status?: string;
  // "YYYY-MM-DD"; empty means "use the status default".
  followUpOn?: string;
} & ApplicationDetails) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return { error: "Unauthorized" };
    }

    if (!data.status) {
      return { error: "Status is required" };
    }

    const parsed = createApplicationSchema.safeParse({
      company: data.company,
      role: data.role,
      appliedAt: new Date(data.appliedAt + "T00:00:00.000Z").toISOString(),
      status: data.status,
      followUpOn: data.followUpOn ? toDateOnly(data.followUpOn).toISOString() : undefined,
      jobUrl: data.jobUrl,
      location: data.location,
      salary: data.salary,
      notes: data.notes,
    });

    if (!parsed.success) {
      const error = parsed.error.issues[0]?.message || "Invalid input";
      return { error };
    }

    const appliedAt = toDateOnly(data.appliedAt);
    await createApplication(session.user.id, {
      company: parsed.data.company,
      role: parsed.data.role,
      appliedAt,
      status: parsed.data.status as ApplicationStatus,
      followUpOn: parsed.data.followUpOn,
      jobUrl: parsed.data.jobUrl,
      location: parsed.data.location,
      salary: parsed.data.salary,
      notes: parsed.data.notes,
    });

    revalidatePath("/applications");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message === "Applied date cannot be in the future") {
      return { error: error.message };
    }
    return { error: "Failed to create application" };
  }
}

export async function updateApplicationAction(
  id: string,
  data: {
    company?: string;
    role?: string;
    appliedAt?: string;
    status?: string;
    // "YYYY-MM-DD"; empty clears the follow-up.
    followUpOn?: string;
  } & ApplicationDetails
) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return { error: "Unauthorized" };
    }

    const updateData: Record<string, unknown> = {};
    if (data.company !== undefined) updateData.company = data.company;
    if (data.role !== undefined) updateData.role = data.role;
    if (data.appliedAt !== undefined) {
      updateData.appliedAt = new Date(data.appliedAt + "T00:00:00.000Z").toISOString();
    }
    if (data.status !== undefined) updateData.status = data.status;
    if (data.followUpOn !== undefined) {
      updateData.followUpOn = data.followUpOn ? toDateOnly(data.followUpOn).toISOString() : null;
    }
    for (const field of APPLICATION_DETAIL_FIELDS) {
      if (data[field] !== undefined) updateData[field] = data[field];
    }

    const parsed = updateApplicationSchema.safeParse(updateData);
    if (!parsed.success) {
      const error = parsed.error.issues[0]?.message || "Invalid input";
      return { error };
    }

    const repoUpdate: Partial<{
      company: string;
      role: string;
      appliedAt: Date;
      status: ApplicationStatus;
      followUpOn: Date | null;
    }> & ApplicationDetails = {};
    if (parsed.data.followUpOn !== undefined) repoUpdate.followUpOn = parsed.data.followUpOn;
    for (const field of APPLICATION_DETAIL_FIELDS) {
      if (parsed.data[field] !== undefined) repoUpdate[field] = parsed.data[field];
    }
    if (parsed.data.company !== undefined) repoUpdate.company = parsed.data.company;
    if (parsed.data.role !== undefined) repoUpdate.role = parsed.data.role;
    if (parsed.data.appliedAt !== undefined) repoUpdate.appliedAt = toDateOnly(data.appliedAt!);
    if (parsed.data.status !== undefined) repoUpdate.status = parsed.data.status;

    const result = await updateApplication(session.user.id, id, repoUpdate);
    if (!result) {
      return { error: "Application not found" };
    }

    revalidatePath("/applications");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message === "Applied date cannot be in the future") {
      return { error: error.message };
    }
    return { error: "Failed to update application" };
  }
}

export async function deleteApplicationAction(id: string) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return { error: "Unauthorized" };
    }

    const deleted = await deleteApplication(session.user.id, id);
    if (!deleted) {
      return { error: "Application not found" };
    }

    revalidatePath("/applications");
    revalidatePath("/dashboard");
    return { success: true };
  } catch {
    return { error: "Failed to delete application" };
  }
}

// CSV import (PRD-016). Re-parses the raw text here: the browser preview is only a preview.
export async function importApplicationsAction(csv: string) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return { error: "Unauthorized" };
    }

    if (typeof csv !== "string" || csv.length > IMPORT_MAX_BYTES) {
      return { error: "The file is too large. Import at most 500 rows at a time." };
    }

    const parsed = parseApplicationsCsv(csv);
    if (parsed.fatal) {
      return { error: parsed.fatal };
    }

    const existing = await listApplications(session.user.id);
    const { rows, duplicates } = dropDuplicateRows(
      parsed.rows,
      existing.map((app) => applicationKey(app.company, app.role, app.appliedAt)),
    );
    if (existing.length + rows.length > MAX_APPLICATIONS_PER_USER) {
      return { error: `You can keep up to ${MAX_APPLICATIONS_PER_USER} applications. This import would go over.` };
    }

    const imported = await createApplications(session.user.id, rows);

    revalidatePath("/applications");
    revalidatePath("/dashboard");
    return { imported, duplicates, invalid: parsed.errors.length };
  } catch {
    return { error: "Failed to import applications" };
  }
}

// Form action for the dashboard Follow-ups list: clears the follow-up date.
export async function completeFollowUpAction(id: string): Promise<void> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    return;
  }

  await updateApplication(session.user.id, id, { followUpOn: null });
  revalidatePath("/dashboard");
  revalidatePath("/applications");
}

export async function getApplicationsAction() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return { error: "Unauthorized", data: [] };
    }

    const apps = await listApplications(session.user.id);
    
    // Serialize
    const serialized = apps.map((app) => ({
      id: app._id.toString(),
      company: app.company,
      role: app.role,
      appliedAt: app.appliedAt instanceof Date ? app.appliedAt.toISOString() : app.appliedAt,
      status: app.status,
      statusChangedAt: app.statusChangedAt instanceof Date ? app.statusChangedAt.toISOString() : app.statusChangedAt,
      jobUrl: app.jobUrl ?? null,
      location: app.location ?? null,
      salary: app.salary ?? null,
      notes: app.notes ?? null,
      followUpOn: app.followUpOn instanceof Date ? app.followUpOn.toISOString() : null,
    }));
    
    return { data: serialized };
  } catch {
    return { error: "Failed to fetch applications", data: [] };
  }
}
