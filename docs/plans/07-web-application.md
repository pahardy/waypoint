# Phase 7: Web Application

Goal: the site itself. Its pages are built alongside phases 3–6. This
document holds the shared structure. Look and feel follow
`docs/BRANDING.md`.

## Pages

| Route | Page | Phase |
|---|---|---|
| `/` | Landing page: what Waypoint is, the three pathways, disclaimer | 0 |
| `/sign-in` | Sign in | 3 |
| `/dashboard` | Progress overview and recommendations | 6 (a placeholder before that) |
| `/learn` | AI instructor chat | 3 |
| `/practice` | Choose a quiz or mock exam | 4 |
| `/practice/[attemptId]` | Quiz or exam in progress, with timer | 4 |
| `/results/[attemptId]` | Results breakdown and question review | 4 |
| `/exercises` and `/exercises/[sessionId]` | Oral and scenario exercises; the URL holds the session, so a reload continues it | 5 |
| `/flight-test` | Flight-test study companion: exercises from TP 13723 with a personal checklist | 5 |
| `/sources` | List of ingested documents with their editions and dates | 2 |
| `/about` | Purpose, limitations, "built with Claude", sources policy | 0 |

## Design system

- Tailwind CSS with design tokens from `docs/BRANDING.md`, defined as
  CSS variables. Light and dark themes.
- A small component set: Button, Card, Badge (official, practice,
  non-CA), CitationChip, Gauge (progress), FlightStrip (list item),
  Timer, Disclaimer.
- Accessibility: WCAG 2.2 AA contrast, full keyboard navigation, and
  no information conveyed by colour alone.
- Mobile first: students will often study on their phones.

## Accounts

Built in `docs/plans/08-accounts.md` (issues #58 to #68).

- Supabase Auth with email magic links: no passwords, no sign-up page.
  The first sign-in creates the account. Locally, every email goes to
  Mailpit.
- One role: student. Instructor access (from the spec) is deferred.
- Public pages: `/`, `/about`, `/sources`, `/sign-in`, `/auth/confirm`.
  Every other page needs a session; `src/proxy.ts` sends signed-out
  visitors to `/sign-in?next=<page>` and the email link returns them
  there.
- The home page shows "Signed in as <email>" with Sign out, which
  returns to `/`, or a Sign in link.

## Data access

- The browser talks only to the FastAPI backend. The backend talks to
  the database. The Supabase stack holds only the users.
- The web app's `request` helper and the `/chat` stream send the access
  token as `Authorization: Bearer <token>`.
- The API's `current_user` dependency verifies the token against the
  stack's JWKS (ES256, audience `authenticated`, the stack's issuer)
  with no call to Supabase per request. The user id is the `sub` claim.
  Missing or bad tokens get 401 "Sign in again." Only `GET /health` and
  `GET /sources` are public.
- Student tables (`attempt`, `conversation`, `exercise_session`,
  `flight_test_checklist`, `objective_mastery`) carry a `user_id`, and
  every query on them filters by it. These filters are the access
  control; there is no Row Level Security, since the browser never
  reaches the database. Another student's record is a 404.
- Shared content (documents, chunks, objectives, questions, exercises)
  has no owner.

## Steps

1. Phase 0: landing page and about page with the brand tokens.
2. Build the component set in isolation, then the chat page (phase 3).
3. Practice pages (phase 4). Exercise pages (phase 5).
4. Dashboard (phase 6).
5. Hosting decision: keep it local, or deploy the frontend and backend
   to a hosting provider. Supabase hosts Auth and the database:
   `docs/plans/09-hosting.md`. Hosting the web app and API is still
   open.

## Progress

`/flight-test`, issue #50 (spec capability 5, the flight-test study
companion):
- The 32 TP 13723 items in guide order, grouped by exercise, as
  checklist rows with a dotted leader and the status as text (TO REVIEW
  or REVIEWED). Each row opens to its aim, a citation chip for its guide
  page, links to the exercises that practise it, a Reviewed checkbox and
  a "Questions for my instructor" note (saved on blur, at most 500
  characters). A count at the top, and the statement that marking items
  reviewed does not mean the student is ready for, or will pass, the
  flight test.
- API: `GET /flight-test`, `PUT /flight-test/{objective_id}` (404 for
  other objectives). Migration 0012 adds `flight_test_checklist` and
  `objective.detail`, which holds the aims from `objectives.yaml`; the
  seed did not store it before, so run `uv run migrate` and `uv run
  seed`.
- Tests: 6 API and database, 3 web unit, 3 end-to-end on desktop and
  phone (mark and note kept after a reload; axe clean in both themes).
  Desktop and phone edit different items, so parallel runs on the shared
  database don't collide.
- Fixed while testing: the checkbox waited for the save before it
  changed, so clicking it showed nothing at first. It now changes at once
  and reverts, with "Not saved.", if the save fails.
- Decisions (simplest option, owner's call): reviewed or not, no other
  status; aims and pages as stored, nothing model-written; exercise links
  go to /exercises.
- Spec capability 5 is covered; sharing with an instructor waits for
  accounts and consent.

`/sources`, issue #54:
- Every row of the `document` table as a card: title, publisher, TP
  number, edition, publication date, download date and a link to the
  original. Two groups, Canadian sources then non-Canadian background,
  each alphabetical by title. Non-CA cards carry the NON-CANADIAN badge
  and say they are background only, not Canadian requirements. Linked
  from the home page.
- API: `GET /sources`, read-only; no migration.
- 11 documents, not the 12 the issue counted: TP 11919 has chunks but is
  kept out of the knowledge base (plan 02), so it has no `document` row.
- Tests: 2 API, 2 web unit, 6 end-to-end on desktop and phone (home page
  link; groups, badge and note; axe clean in both themes). The CI
  database has no documents, so the stub server returns two fixed ones
  (CARs and the FAA PHAK) in place of the query.

`/about`, issue #56:
- A static page with four sections: what Waypoint is, limitations,
  built with Claude, and the sources policy, which links to `/sources`.
  Linked from the home page. No API change.
- Worded to match the app, not the issue text: PSTAR questions are
  TC's own (TP 11919, OFFICIAL); only PPAER questions and the exercises
  are Waypoint-written. It also says no flight instructor has reviewed
  them yet (the plan 04 and 05 review gates were skipped).
- Tests: 6 end-to-end on desktop and phone (home page to /about to
  /sources; the four headings; axe clean in both themes). No unit test:
  the page has no logic.

## Tests

Component (CI, Vitest and React Testing Library):
- Each shared component renders its states, for example the Badge
  variants, a Gauge at 0%, 60% and 100%, and the Timer near zero.
- Gauges and status colours have text equivalents.

Accessibility (CI):
- An automated accessibility scan (axe, through Playwright) on each
  route in both themes, with no serious or critical issues.

End-to-end (CI, Playwright, stub LLM):
- Sign in with a test account on the local Supabase stack.
- Chat, a full quiz, results and the dashboard, each at desktop and
  phone sizes.
- Unauthenticated users are redirected from protected pages to sign-in.
- The disclaimer is present on every page.

API (CI):
- Requests with a missing, expired or invalid token get 401.

## Done when

- All routes work on a phone-sized screen and in both themes.
- End-to-end checks cover sign-in, chat, a full quiz and the results
  page.
