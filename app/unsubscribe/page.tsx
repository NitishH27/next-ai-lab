import Link from "next/link";
import AuthShell from "@/components/auth/AuthShell";
import { env } from "@/lib/env";
import { verifyFollowUpUnsubscribe } from "@/lib/follow-up-token";
import { turnOffFollowUpEmailsAction } from "./actions";

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { u, s, done } = await searchParams;

  if (done === "1") {
    return (
      <AuthShell variant="unsubscribe">
        <p className="field-success" role="status">
          Follow-up reminder emails are off. You can turn them back on from your profile.
        </p>
        <p className="auth-switch"><Link href="/dashboard">Go to JobFlow</Link></p>
      </AuthShell>
    );
  }

  const valid =
    typeof u === "string" &&
    typeof s === "string" &&
    verifyFollowUpUnsubscribe(u, s, env.BETTER_AUTH_SECRET);

  return (
    <AuthShell variant="unsubscribe">
      {valid ? (
        // Confirm with a button: link scanners in mail clients open links, but do not submit forms.
        <form className="auth-form" action={turnOffFollowUpEmailsAction}>
          <input type="hidden" name="u" value={u} />
          <input type="hidden" name="s" value={s} />
          <button className="button button-primary" type="submit">Turn off follow-up emails</button>
        </form>
      ) : (
        <p className="field-error" role="alert">
          This link is invalid. You can manage reminder emails from your profile.
        </p>
      )}
      <p className="auth-switch"><Link href="/profile">Manage in profile</Link></p>
    </AuthShell>
  );
}
