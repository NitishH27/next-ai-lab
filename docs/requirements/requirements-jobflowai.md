# JobFlowAI — Requirements Analysis (2026-12-08)

Source of truth for *why* PRD-013, PRD-014 and PRD-015 exist. The PRD sections hold the testable requirements; this file holds the problem framing, constraints, assumptions and scope decisions behind them.

## 1. Problem Statement Brief

**Who:** People actively job hunting who send many applications over weeks and want to keep track of them. (Stated by the owner; see assumption A1.)

**Jobs to be done:**

| # | When I… | I want to… | So I can… |
|---|---|---|---|
| J1 | have sent applications that go quiet | be told which ones need a follow-up, and when | follow up while it still matters, or move on, without keeping a mental list |
| J2 | find a posting I want to apply to | log it in a few seconds without retyping its details | keep a complete record and not skip logging under time pressure |
| J3 | prepare an application for a specific posting | quickly see how my background matches it and get a tailored first draft | send a stronger, more relevant application without spending an hour on each one |

**What they do today:** Spreadsheets, notes, or memory for follow-ups. Copy-paste or skipping for capture. Manually editing the resume or cover letter per posting, or sending the same generic version.

**What JobFlowAI does today:**
- **J1:** The dashboard flags applications as "stale" after 14 days with no status change. The user has to visit the dashboard to see it, and the flag is a count, not a to-do list.
- **J2:** Every field is typed into the drawer by hand.
- **J3:** Not addressed. The profile holds only personal details: no resume text, skills or job description.

**Problems the owner selected:** forgetting follow-ups, slow job capture, and slow tailoring. **Not selected:** "don't know what works" (analytics). It is deferred, not rejected.

## 2. Need Hierarchy (solution-free)

1. **Must notice overdue follow-ups without opening the app to check** (J1)
   - Each application can carry a "next action by" date.
   - Overdue and due-today items are listed in one place, most urgent first.
   - The user is reminded outside the app, at most once a day, and can turn reminders off.
2. **Must record a posting with less typing than today** (J2)
   - The user can paste the posting's text and get the drawer pre-filled.
   - The user always reviews and can correct the result before it is saved.
   - The posting text is kept with the application. J3 depends on this.
   - Capture still works by hand when the assist is unavailable.
3. **Must shorten tailoring for one posting** (J3)
   - The user keeps one base resume (text) in their profile.
   - For one application, the user can see which posting requirements their resume covers and which it doesn't.
   - The user can get a cover letter and tailored bullet drafts that **only use facts from their resume**.
   - Drafts are editable, copyable, and kept with the application.

## 3. Constraint Inventory

### Real constraints (facts)
| # | Constraint | Consequence |
|---|---|---|
| C1 | **No paid services** (owner decision) | Any AI capability must run on a free tier or free option. Current paid-capable stack: Atlas (free/M0 in dev; PRD-005 planned M10 for prod, which conflicts with C1 and needs a decision), Resend free tier, Vercel Hobby. |
| C2 | Vercel Hobby scheduled jobs run at most **once per day** | Reminders are a daily digest, not real-time. |
| C3 | Resend free tier: about **100 emails/day, 3,000/month** | Daily digests cap out around 100 active users. Above that, the reminder channel needs rethinking. |
| C4 | Existing stack and process: Next.js 16, Better Auth, MongoDB, PRD → grill → TASKS, `node --test` | New requirements must fit owner-scoped repositories, additive schema, and the design system. |
| C5 | Free AI tiers are rate-limited per minute and per day | AI features need per-user daily caps and must handle "quota exhausted" without losing the user's work. |
| C6 | Resume and posting text are personal data | Sending them to a third party requires the user to be told, and to opt in, before the first use. |

### Assumptions (unvalidated, check before building)
| # | Assumption | How to validate | If false |
|---|---|---|---|
| A1 | Job hunters beyond the owner want this | Ask 5 real job seekers which of J1–J3 hurts most; watch one person log a week of applications | Re-rank PRD-013–015 by their answers |
| A2 | **A free AI option exists with enough quota and acceptable data terms** (does not train on user resumes, allows this use, works from the deployed server) | Before PRD-014 grilling: compare 2–3 free options on quota, latency, extraction quality on 10 real postings, and the data-use clause | **Project-level risk for PRD-014/015.** Fallbacks: manual-only capture; tailoring deferred; or revisit C1 |
| A3 | Pasting posting text is enough; fetching from a URL isn't needed for v1 | Try 10 real postings: how many paste cleanly? | Add URL fetch later (many job boards block automated fetching; it may never be reliable) |
| A4 | Users will keep a base resume as plain text in the profile | Ask the 5 users from A1; check if pasting from a PDF loses structure | Consider resume file upload and parsing (PRD-007 phase) |
| A5 | An email digest is the right reminder channel | Ask the A1 group; measure digest open and click rate after launch | In-app only, or browser notifications |

### Pre-mortem: "It's six months later and these features failed. Why?"
- The free AI quota ran out or its terms changed, and capture and tailoring broke for everyone → caps, graceful fallback, and a provider-swap boundary (PRD-014).
- The AI invented experience in a cover letter and a user sent it → the "only facts from the resume" rule with a visible check (PRD-015).
- Users ignored reminders because they were noisy → one digest a day, only when something is due, one-click off (PRD-013).
- Nobody set follow-up dates → a default date from status, so the feature works with zero effort (PRD-013).

## 4. Scope Definition

### Force-ranked (no ties)
1. **PRD-013 — Follow-up reminders.** Most selected pain, zero cost, no AI risk, and builds on the existing stale logic.
2. **PRD-014 — Paste-to-fill capture.** The first AI feature. It sets up the shared AI rules (consent, caps, fallback) and stores the posting text that PRD-015 needs.
3. **PRD-015 — Tailoring assist.** Highest value per application, but depends on PRD-014 (posting text), a base resume, and A2.

### MoSCoW for this round
- **Must:** PRD-013 next-action date, due list, daily digest with opt-out.
- **Should:** PRD-014 paste-to-fill, plus posting text stored on the application.
- **Could:** PRD-015 match summary, cover letter, and bullet drafts.
- **Won't (this round):** see the deferred list.

### Deferred, with triggers to reconsider
| Item | Reconsider when |
|---|---|
| "What's working" analytics (response rate by source or role) | Users have more than 30 applications each with stored postings, or an A1 interview ranks it top |
| Capture from URL or a browser extension | A3 fails (paste is too clumsy for most postings) |
| Interview prep from the posting | PRD-015 ships and drafts are used (most applications get at least one) |
| Resume file upload and parsing (PRD-007 phase) | A4 fails |
| Kanban board, tags, contacts | A user asks for it |
| Paid AI model or provider | C1 is relaxed, or A2 fails |
| Real-time or push reminders | A5 fails, or a daily digest proves too slow |

## 5. What would make these requirements wrong
- A1 interviews show tailoring, not follow-ups, is the main pain (re-rank).
- A2 finds no free AI option with acceptable data terms (PRD-014/015 blocked under C1).
- Users don't paste postings (no description stored, so PRD-015 has no input).
