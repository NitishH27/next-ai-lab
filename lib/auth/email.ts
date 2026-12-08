import {
  passwordResetEmailContent,
  signInAlertEmailContent,
  verificationEmailContent,
  welcomeEmailContent,
  type EmailContent,
} from "./email-templates.ts";

export {
  escapeHtml,
  followUpDigestEmailContent,
  formatSignInTime,
  getFirstName,
  passwordResetEmailContent,
  renderEmailLayout,
  signInAlertEmailContent,
  summarizeUserAgent,
  toSafeHttpUrl,
  verificationEmailContent,
  welcomeEmailContent,
} from "./email-templates.ts";

type EmailUser = {
  email: string;
  name?: string | null;
};

type ResendConfig = {
  apiKey: string;
  from: string;
  replyTo?: string;
};

const DEFAULT_FROM = "JobFlowAI <onboarding@resend.dev>";
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const MAX_ERROR_DETAIL = 300;

export class ResendDeliveryError extends Error {
  readonly status: number;

  constructor(status: number, detail: string) {
    super(`Resend rejected the email (${status}): ${detail}`);
    this.name = "ResendDeliveryError";
    this.status = status;
  }
}

function isSafeHeaderValue(value: string): boolean {
  return !/[\r\n]/.test(value);
}

function getResendConfig(): ResendConfig | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || DEFAULT_FROM;
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || undefined;

  if (!apiKey) {
    return null;
  }

  if (!replyTo && process.env.NODE_ENV === "production") {
    throw new Error(
      "EMAIL_REPLY_TO is required in production when email sending is enabled. Add it to the environment before deploying.",
    );
  }

  if (!isSafeHeaderValue(from) || (replyTo && !isSafeHeaderValue(replyTo))) {
    throw new Error("EMAIL_FROM and EMAIL_REPLY_TO must not contain CR or LF characters.");
  }

  return { apiKey, from, replyTo };
}

function toPayload(config: ResendConfig, to: string, content: EmailContent): Record<string, string> {
  if (!isSafeHeaderValue(to)) {
    throw new Error("Recipient email must not contain CR or LF characters.");
  }

  const payload: Record<string, string> = {
    from: config.from,
    to,
    subject: content.subject,
    text: content.text,
    html: content.html,
  };

  if (config.replyTo) {
    payload.reply_to = config.replyTo;
  }

  return payload;
}

async function postToResend(config: ResendConfig, endpoint: string, body: unknown): Promise<void> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, MAX_ERROR_DETAIL);
    throw new ResendDeliveryError(response.status, detail);
  }
}

async function postEmail(
  config: ResendConfig,
  to: string,
  content: EmailContent,
): Promise<void> {
  await postToResend(config, RESEND_ENDPOINT, toPayload(config, to, content));
}

const RESEND_BATCH_ENDPOINT = "https://api.resend.com/emails/batch";
const RESEND_BATCH_LIMIT = 100;

/**
 * Sends many messages through Resend's batch endpoint, up to 100 per request,
 * so a daily digest run stays inside the free tier's request rate.
 * Returns false without sending when RESEND_API_KEY is not set.
 */
export async function sendEmailBatch(
  messages: { to: string; content: EmailContent }[],
): Promise<boolean> {
  const config = getResendConfig();

  if (!config) {
    console.info(`[email] ${messages.length} batched email(s) were not sent (no RESEND_API_KEY).`);
    return false;
  }

  for (let start = 0; start < messages.length; start += RESEND_BATCH_LIMIT) {
    const chunk = messages.slice(start, start + RESEND_BATCH_LIMIT);
    await postToResend(
      config,
      RESEND_BATCH_ENDPOINT,
      chunk.map((message) => toPayload(config, message.to, message.content)),
    );
  }

  return true;
}

/**
 * Sends the Better Auth verification email through Resend.
 *
 * Without RESEND_API_KEY the link is logged to the server console so local
 * development works before the sending domain is verified. Production must
 * have a key, otherwise sign-up would silently never deliver the email.
 */
export async function sendVerificationEmail({
  user,
  url,
}: {
  user: EmailUser;
  url: string;
}): Promise<void> {
  const config = getResendConfig();

  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "RESEND_API_KEY is not set, so verification emails cannot be sent. Add it to the environment before deploying.",
      );
    }

    console.info(
      `[auth] Verification email for ${user.email} was not sent (no RESEND_API_KEY). Open this link:\n${url}\n`,
    );
    return;
  }

  await postEmail(
    config,
    user.email,
    verificationEmailContent(url, user.name),
  );
}

/**
 * Sends the Better Auth password reset email. Same delivery rules as
 * verification: log the link in development, require a key in production.
 */
export async function sendPasswordResetEmail({
  user,
  url,
}: {
  user: EmailUser;
  url: string;
}): Promise<void> {
  const config = getResendConfig();

  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "RESEND_API_KEY is not set, so password reset emails cannot be sent. Add it to the environment before deploying.",
      );
    }

    console.info(
      `[auth] Password reset email for ${user.email} was not sent (no RESEND_API_KEY). Open this link:\n${url}\n`,
    );
    return;
  }

  await postEmail(config, user.email, passwordResetEmailContent(url, user.name));
}

/**
 * Sends the one-time welcome message when verification completes.
 *
 * Callers treat this as best effort: a failure is logged and never changes the
 * verification result. There is no delivery ledger because verification is a
 * one-time transition.
 */
export async function sendWelcomeEmail({
  user,
  appUrl,
}: {
  user: EmailUser;
  appUrl: string;
}): Promise<void> {
  const config = getResendConfig();

  if (!config) {
    console.info("[auth] Welcome email was not sent (no RESEND_API_KEY).");
    return;
  }

  await postEmail(
    config,
    user.email,
    welcomeEmailContent({ name: user.name, appUrl }),
  );
}

/**
 * Sends a new sign-in alert for a later session.
 *
 * Callers decide whether the session is later than the user's first and treat
 * delivery as best effort.
 */
export async function sendSignInAlertEmail({
  user,
  signedInAt,
  userAgent,
}: {
  user: EmailUser;
  signedInAt: Date | string | number;
  userAgent?: string | null;
}): Promise<void> {
  const config = getResendConfig();

  if (!config) {
    console.info("[auth] Sign-in alert email was not sent (no RESEND_API_KEY).");
    return;
  }

  await postEmail(
    config,
    user.email,
    signInAlertEmailContent({
      name: user.name,
      email: user.email,
      signedInAt,
      userAgent,
      replyTo: config.replyTo,
    }),
  );
}
