"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth/config";
import {
  createApplication,
  deleteApplication,
  updateApplication,
} from "@/lib/repositories/applications";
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
    }> & ApplicationDetails = {};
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

export async function getApplicationsAction() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return { error: "Unauthorized", data: [] };
    }

    const { listApplications } = await import("@/lib/repositories/applications");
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
    }));
    
    return { data: serialized };
  } catch {
    return { error: "Failed to fetch applications", data: [] };
  }
}
