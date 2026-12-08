import AuthShell from "@/components/auth/AuthShell";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { token, error } = await searchParams;
  // Better Auth redirects here with ?error=INVALID_TOKEN when the link is bad or expired.
  const validToken = typeof token === "string" && token && !error ? token : null;

  return (
    <AuthShell variant="reset">
      <ResetPasswordForm token={validToken} />
    </AuthShell>
  );
}
