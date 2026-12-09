# Application Architecture

## Current Structure

```text
next-ai-lab/
├── app/                 # App Router routes, layouts, and global styles
│   ├── (workspace)/     # URL-transparent signed-in route group
│   │   ├── layout.tsx   # Shared server session guard and top-nav shell
│   │   ├── dashboard/page.tsx # Dashboard route
│   │   ├── applications/ # Applications tracker page and Server Actions
│   │   └── profile/     # Profile page, loading/error states, and Server Action
│   ├── api/
│   │   ├── applications/ # GET/POST list and create; [id] PATCH/DELETE
│   │   ├── auth/[...all]/ # Better Auth endpoints
│   │   └── cron/follow-ups/ # Daily follow-up digest, called by Vercel Cron (vercel.json)
│   ├── page.tsx         # Routes / to login or dashboard
│   ├── login/page.tsx   # Login route
│   ├── signup/page.tsx  # Signup route
│   ├── forgot-password/ # Request a password reset email
│   ├── reset-password/  # Set a new password from the emailed token
│   ├── unsubscribe/     # Signed-link opt-out from follow-up emails (no session needed)
│   ├── layout.tsx       # Root HTML shell and shared layout
│   ├── globals.css      # Global styles
│   └── favicon.ico      # Application icon
├── components/
│   ├── applications/    # AG Grid list, create/edit drawer, and grid CSS
│   ├── auth/            # Reusable auth layouts, controls, and forms
│   ├── dashboard/       # Dashboard summary strip and trend chart
│   ├── layout/          # Signed-in workspace shell and sticky top navigation
│   └── profile/         # Profile summary card, personal-details form, and component CSS
├── lib/                 # Shared auth, application, database, navigation, profile, summary, and trend helpers
│   ├── db/              # Cached MongoClient, database accessors, stored document types
│   ├── integration/     # Atlas-backed integration tests for the dedicated jobflow_test database
│   ├── repositories/    # Server-only, owner-scoped collection access
│   └── validators/      # Server-side input guards shared by repositories and routes
├── migrations/          # migrate-mongo index migrations; never edit an applied migration
├── scripts/             # Operational checks such as the Atlas connectivity check
├── public/              # Static assets served from the site root
├── AGENTS.md            # Contributor guide
├── RULES.md             # Development rules
├── SYSTEM_DESIGN.md     # Shared UI and visual design standards
├── ARCHITECTURE.md      # This architecture guide
├── CHANGLOG.md          # Codex change log
├── package.json         # Scripts and dependencies
├── next.config.ts       # Next.js configuration
├── tsconfig.json        # TypeScript configuration and @/* alias
└── eslint.config.mjs    # ESLint configuration
```

## Structure to Follow

- Keep URL routes, route layouts, loading and error boundaries, and route-specific UI under `app/`, following the App Router file conventions.
- Keep the root layout and global CSS in `app/layout.tsx` and `app/globals.css`.
- As the app grows, group reusable UI in `components/`, shared helpers in `lib/`, and shared TypeScript definitions in `types/`. Create these folders only when there is code to put in them.
- Keep reusable authentication UI in `components/auth/` and server session access in `lib/auth/`. Sessions are managed by Better Auth, and route protection stays server-side.
- Keep transactional email content in `lib/auth/email-templates.ts` and the Resend transport in `lib/auth/email.ts`. The template module is pure and owns the shared table layout, email-only palette, escaping, safe-URL validation, and the verification, welcome, and sign-in-alert bodies. The transport reads `RESEND_API_KEY`, `EMAIL_FROM`, and `EMAIL_REPLY_TO`, sends one raw `fetch` request with a 10-second timeout, and never exposes the key. Better Auth triggers the welcome from `emailVerification.afterEmailVerification` and the alert from `databaseHooks.session.create.after` only when the user already has more than one active session. There is deliberately no welcome ledger, outbox, retry queue, or delivery webhook: verification is once-per-account and welcome/alert delivery is best effort. The password reset email is sent from `emailAndPassword.sendResetPassword` without awaiting it, so known and unknown emails respond in the same time; reset tokens last one hour and a reset revokes every session.
- Follow-up reminders (PRD-013): `followUpOn` rules live as pure helpers in `lib/applications.ts` (`FOLLOW_UP_OFFSET_DAYS`, `defaultFollowUpOn`, `nextFollowUpOn`, `getDueFollowUps`) and the repository applies them. A date the user changes wins; otherwise a status change resets it. The daily digest logic is `lib/follow-up-digest.ts`, written with injected dependencies so it can be tested; `app/api/cron/follow-ups/route.ts` only checks `CRON_SECRET` and wires in the repositories. The opt-out (`followUpEmails`) and the once-per-UTC-day claim (`followUpDigestSentOn`) live on the user's `profiles` document. The claim is an upsert guarded by the unique `userId` index, so a rerun never sends twice. Digests go out through Resend's batch endpoint (`sendEmailBatch`), capped at 80 a day. Unsubscribe links are HMAC-signed with `BETTER_AUTH_SECRET` for that one purpose (`lib/follow-up-token.ts`).
- CSV import (PRD-016): the parser and row rules live in `lib/applications-csv.ts`, which has no server imports so the import drawer can preview in the browser; `importApplicationsAction` re-parses the raw text on the server before `createApplications` inserts. Both drawers share `components/applications/useDrawerFocus.ts` for scroll lock, focus trap, Escape, and focus return.
- Auth rate limits live in `lib/auth/rate-limit.ts` (Better Auth `database` storage, collection `rateLimit`). The limiter runs only on HTTP calls to `/api/auth/*`; server code calling `auth.api.*` directly is not limited.
- Application detail fields (`jobUrl`, `location`, `salary`, `notes`) are listed once in `APPLICATION_DETAIL_FIELDS` in `lib/validators/applications.ts`; the validator, repository, and Server Actions loop over that list. They are optional and unindexed, so they need no migration, and older documents read them as `null`.
- Put every signed-in page under the `app/(workspace)/` route group so it inherits the shared server session guard and `WorkspaceShell`. Keep `/login`, `/signup`, and the root `/` redirect outside the group because they are full-screen pre-authentication screens.
- Keep the workspace frame in `components/layout/WorkspaceShell.tsx`; it owns the sticky top navigation, account and mobile disclosures, page header, skip link, and `<main id="workspace-content">` region. Pages under the group render only their content. Keep disclosure state in the shell and return focus to the trigger when Escape closes a panel.
- Keep workspace navigation records, page labels, and titles in `lib/navigation.ts`; the top navigation, mobile menu, shell header, and account panel must read that single source rather than maintaining duplicate maps. Records with `inPrimaryNav: false` (currently `/profile`) still supply page metadata but render only from the account panel, not as primary tabs. Keep the page-to-icon mapping in `WorkspaceShell.tsx` and never fall back to the dashboard icon for another route.
- Keep the dashboard summary strip and applications trend chart in `components/dashboard/`, and application types, summary, and weekly trend helpers in `lib/applications.ts`. The summary reads the summary object only and the chart reads the weekly helper; neither recounts statuses. Use `recharts` as the single chart library for chart UI. The dashboard page is a Server Component; only the interactive chart is a Client Component.
- Keep Profile UI in `components/profile/`: `ProfileSummary` renders the read-only identity card and `PersonalDetailsForm` owns the client-side form state. Keep profile types, limits, initials, UTC member-since formatting, email-verification state, and serializers in `lib/profile.ts`; the personal-details schema in `lib/validators/profile.ts`; the testable lazy-upsert logic in `lib/repositories/profiles-core.ts`; the server-only wrapper in `lib/repositories/profiles.ts`; and save orchestration in `lib/profile-save.ts`. `app/(workspace)/profile/page.tsx` is a dynamic Server Component that re-checks the session and reads the owner's profile before passing serialized values to the form. The Server Action derives the user from `auth.api.getSession`, saves the profile first, then updates the canonical name through `auth.api.updateUser` only when it changed. Better Auth's `nextCookies()` plugin is required so the refreshed cached session cookie is persisted for `router.refresh()`. A name-only failure returns the partial result and keeps the saved profile fields.
- Use the text `JobFlow` wordmark with the accent dot and Lucide for every icon. Store only files that should be served as-is in `public/`; there are no logo images, Lottie files, or sidebar brand tiles.
- Keep server-only integrations and secrets out of client components. Read configuration from environment variables and never commit secret values.
- Keep MongoDB access in `lib/db/`: one cached `MongoClient` per process, explicit collection names, and the six domain collections plus `migrate-mongo`'s `changelog`. Use environment-suffixed database names (`jobflow_dev`, `jobflow_test`, `jobflow_preview`, `jobflow_prod`). Create indexes through `migrations/`, never ad hoc Atlas UI edits; do not rewrite an applied migration. The server-only repository is the ownership boundary and must reject future application dates instead of clamping them. Profiles are owner-scoped by a unique `userId` index and are created lazily on the first successful Personal details save; reads must never create a document.
- Prefer Server Components. Mark a component with `"use client"` only when it needs browser APIs, state, effects, or interactive event handlers.
- Use the configured `@/*` alias for imports from the repository root. Keep modules focused and avoid duplicating shared behavior.

## Change Guidance

Before changing app code, consult the relevant Next.js 16 guide in `node_modules/next/dist/docs/`. Update this document when the project adopts a lasting structural change. Run `npm test` and `npm run lint`, and run `npm run build` for changes affecting routes or production behavior. When a change touches the profiles collection or its lazy-upsert logic, also run `npm run test:integration` against the dedicated `jobflow_test` database; that suite creates a uniquely named collection and drops it afterwards.
