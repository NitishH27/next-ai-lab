"use server";

import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { verifyFollowUpUnsubscribe } from "@/lib/follow-up-token";
import { setFollowUpEmailsEnabled } from "@/lib/repositories/profiles";

// Signed-link opt-out: works without a session, and the signature can only turn
// off follow-up emails for the user it was issued to.
export async function turnOffFollowUpEmailsAction(formData: FormData): Promise<void> {
  const userId = String(formData.get("u") ?? "");
  const signature = String(formData.get("s") ?? "");

  if (!verifyFollowUpUnsubscribe(userId, signature, env.BETTER_AUTH_SECRET)) {
    redirect("/unsubscribe");
  }

  await setFollowUpEmailsEnabled(userId, false);
  redirect("/unsubscribe?done=1");
}
