# Phase 8: Accounts

Goal: each student signs in and sees only their own study records.

Plan 07 chose Supabase Auth with email magic links and one role,
student. This plan keeps those choices and settles the rest before any
code. Issue #58.

## Decisions

Each is the simplest option that works; alternatives are noted where
they were close.

1. **Supabase runs locally only, for now.** The Supabase CLI's local
   stack (`supabase start`) in development and CI. A hosted project
   waits for the hosting decision (plan 07, step 5); moving to it
   changes environment variables only.
2. **Two databases.** *Replaced by plan 09 (issue #70): one hosted
   Supabase project holds Auth and the app database, and locally the
   stack's own Postgres replaced `compose.yaml` (#76).* The app keeps its own pgvector database
   (`compose.yaml`). The Supabase stack holds only the users
   (`auth.users`). `user_id` columns are plain `uuid`s with no foreign
   key to `auth.users`, since that table lives in the other database.
   Moving the app into Supabase's Postgres is possible later but is not
   needed for accounts.
3. **Magic links only.** No passwords and no social sign-in. Locally,
   every email goes to Mailpit, so any address works and none leaves
   the machine.
4. **Asymmetric token signing, the same locally and hosted.**
   `supabase/config.toml` sets `[auth] signing_keys_path` to an ES256
   key made by `supabase gen signing-key --algorithm ES256`. The key
   file is git-ignored; development and CI generate their own. Without
   it, the local stack falls back to the shared HS256 secret, which the
   hosted platform no longer recommends.
5. **The API checks tokens itself.** A FastAPI dependency,
   `current_user`, reads `Authorization: Bearer <access token>`,
   verifies it with PyJWT against the stack's JWKS
   (`<SUPABASE_URL>/auth/v1/.well-known/jwks.json`, via `PyJWKClient`),
   with `algorithms=["ES256"]`, `audience="authenticated"` and the
   issuer `<SUPABASE_URL>/auth/v1`. The user id is the `sub` claim. No
   call to Supabase per request.
6. **The browser sends the token.** The web app uses `@supabase/ssr`
   (`createBrowserClient`, `createServerClient`). The shared `request`
   helper adds the current access token to every API call. CORS allows
   the `Authorization` header.
7. **`proxy.ts` keeps sessions fresh and redirects.** Next.js 16 renamed
   Middleware to Proxy. `src/proxy.ts` refreshes the Supabase session
   cookie and sends signed-out visitors on protected pages to
   `/sign-in?next=<page>`. Per the Next.js docs this is an optimistic
   check only; the API's token check is the real one.
8. **Existing local rows go to a placeholder owner.** The migration
   gives existing student rows the nil uuid
   (`00000000-0000-0000-0000-000000000000`), which no real user has, so
   they become invisible rather than deleted. The owner can claim them
   with one `UPDATE ... SET user_id = '<their id>'` per table, noted in
   the README. Deleting them was simpler still but loses local history.
9. **Another user's record is a 404, not a 403.** It doesn't confirm
   that the record exists.

## Sign-in flow

1. `/sign-in`: an email field and a "Send sign-in link" button, which
   calls `signInWithOtp({ email, options: { emailRedirectTo } })`. The
   page then says to check email; locally, Mailpit at
   `http://127.0.0.1:54324`.
2. The link goes to `/auth/confirm?token_hash=...&type=email&next=...`,
   a route handler that calls `verifyOtp({ type, token_hash })`, which
   sets the session cookie, then redirects to `next` (default
   `/dashboard`). A failure shows `/sign-in` with "That link has expired
   or was already used. Send a new one."
3. Signing in for the first time creates the account. No separate
   sign-up.
4. A "Sign out" button in the header of signed-in pages calls
   `signOut()` and returns to `/`.
5. The magic-link email template uses `{{ .TokenHash }}` so the link
   reaches `/auth/confirm` (set in `supabase/templates/magic_link.html`
   and `config.toml`).

## Data ownership

Migration 0013 adds `user_id uuid NOT NULL` to the five student-owned
tables, filling existing rows with the nil uuid (decision 8):

| Table | Change |
|---|---|
| `conversation` | `user_id`; index on it |
| `attempt` | `user_id`; index on it (`attempt_item` follows its attempt) |
| `exercise_session` | `user_id`; index on it (`stage_answer` follows its session) |
| `flight_test_checklist` | `user_id`; primary key becomes `(user_id, objective_id)` |
| `objective_mastery` | `user_id`; primary key becomes `(user_id, objective_id)` |

Every query on these tables filters by `user_id`. Reads by id add
`AND user_id = %s`, so another user's id finds nothing and returns 404.

Shared content (`document`, `chunk`, `objective`, `question`, exercise
YAML files) has no owner.

## Public and protected

| Route | Signed out | Signed in |
|---|---|---|
| `/`, `/about`, `/sources`, `/sign-in`, `/auth/confirm` | yes | yes |
| `/learn`, `/practice`, `/practice/[id]`, `/results/[id]`, `/exercises`, `/exercises/[id]`, `/flight-test`, `/dashboard` | redirect to `/sign-in` | yes |

API:
- Public: `GET /health`, `GET /sources`.
- Signed in: everything else, including the shared-content reads
  (`/exams/{exam}`, `/exercises`), since only signed-in pages call them,
  and `/retrieve` and `/chat`, which spend money on embeddings and
  model calls.

Missing, expired, badly signed or wrong-audience tokens get 401 with
"Sign in again."

## Tests

API (pytest; tokens signed by a test ES256 key, with `PyJWKClient`
replaced by that key through a dependency override, so no Supabase
stack is needed):
- Missing, expired, wrongly signed and wrong-audience tokens get 401 on
  a protected route; `/health` and `/sources` don't need one (plan 07).
- Requests without a valid session are rejected on `/chat` and
  `/conversations/{id}` (plan 03).
- User B gets 404 for user A's attempt, conversation and exercise
  session (plan 04).
- User B's progress, confidence and flight-test checklist are empty
  after user A's quiz and marks (plan 06).
- Migration 0013 on a database with existing rows: they get the nil
  uuid.

Web unit (Vitest):
- `request` sends the access token in `Authorization`.
- `/sign-in` shows the check-your-email message after sending.

End-to-end (Playwright, real local Supabase stack, stub model):
- Sign in through the UI: enter an email, read the newest message
  from Mailpit's API (`GET /api/v1/messages`, then the message), open
  its link, land on the dashboard (plan 07).
- Signing in once per test run, saved with Playwright's `storageState`
  and reused by the existing specs, so they keep working unchanged.
- A signed-out visit to `/dashboard` lands on `/sign-in`, then back on
  `/dashboard` after signing in (plan 07).
- Two users: B can't see A's quiz result page (404 message) or A's
  dashboard numbers.
- Sign out returns to `/` and `/dashboard` then redirects.
- axe clean on `/sign-in` in both themes.

CI: the e2e job installs the Supabase CLI (`supabase/setup-cli`),
generates the signing key, runs `supabase start` (excluding unused
services such as Storage, Realtime, Studio and Edge Functions), and
passes the URL and keys from `supabase status` to the API and web app.

## Steps

Each is one issue and leaves the app working.

1. **Local Supabase and sign-in.** `supabase init`, the signing key,
   config and email template; `/sign-in`, `/auth/confirm`, sign out;
   `proxy.ts` session refresh, with no redirects yet. E2E: sign in via
   Mailpit. CI starts the stack.
2. **Protect pages and the API.** `current_user` on every non-public
   route; the token in `request`; `proxy.ts` redirects. API 401 tests;
   e2e `storageState` so the existing specs sign in once. No ownership
   yet: every signed-in user still shares one set of records.
3. **Ownership of attempts, end to end.** Migration 0013 for `attempt`
   only; filtered queries; the two-user attempt tests (plan 04).
4. **Ownership of the remaining tables.** `conversation`,
   `exercise_session`, `flight_test_checklist`, `objective_mastery`;
   the plan 03 and 06 tests; the two-user dashboard e2e.
5. **Docs.** README setup (`supabase start`, Mailpit, claiming old
   rows), plan 07's Accounts and Data access sections, and closing the
   deferred-test notes in plans 03, 04 and 06.

Step 3 adds `user_id` to `attempt` in its own migration (0013) and step
4 to the rest (0014), so each step ships alone.

## Progress

Step 1 (local Supabase and sign-in), issue #60:
- `supabase init` at the repo root, with Supabase CLI 3.5.0 (Homebrew).
  Storage, Realtime, Studio, Edge Functions and Analytics are off. The
  magic-link template links to `/auth/confirm?token_hash=...&type=email`.
- `/sign-in`, `/auth/confirm` and `src/proxy.ts` (session refresh with
  `getClaims()`, no redirects). The home page shows "Signed in as
  <email>" with Sign out, or a Sign in link. API unchanged.
- Token checked on the running stack (2026-12-03): a user's access token
  has `alg: ES256` with the `kid` of the only key in the JWKS (EC, no
  shared secret), `iss: http://127.0.0.1:54321/auth/v1`,
  `aud: authenticated`, and the user id in `sub`. Step 2 can rely on
  decision 5 as written.
- Differences from the plan:
  - CLI 3.5.0 writes `supabase/config.jsonc`, not `config.toml`. The
    settings are the same.
  - `supabase gen signing-key` needs the key file to exist, and asks
    before overwriting it. `echo '[]'` then `--append` runs without the
    question, which CI needs.
  - With Cache Components on, a session read must sit behind
    `<Suspense>`. And the Supabase server client reads the clock while
    loading a session, which Next rejects during a prerender
    ("unstable value `Date.now()`", reproduced with a signed-in request
    to `/`). The server `createClient()` now calls `await connection()`
    first.
- Tests: 3 web unit (sent, error, failed link); 8 end-to-end on desktop
  and phone against the real stack (sign in through Mailpit and sign
  out; a used link returns to `/sign-in`; axe clean on `/sign-in` in
  both themes). The home page unit test mocks `SignInStatus`, an async
  Server Component that Testing Library can't render.
- CI: the e2e job installs the CLI (`supabase/setup-cli@v3.2.0`, CLI
  3.5.0), makes a signing key, starts the stack, and passes the URL and
  publishable key from `supabase status -o env`.

Step 2 (protect pages and the API), issue #62:
- API: `auth.current_user` (PyJWT 2.15.1, `PyJWKClient` cached once per
  process) on an `APIRouter` holding every route except `GET /health` and
  `GET /sources`. New variable `SUPABASE_URL`. CORS allows `Authorization`.
- Web: `request` and the `/chat` stream add the token from the browser
  client's `getSession()`. `proxy.ts` redirects signed-out visitors on
  protected pages to `/sign-in?next=<path>`; the form sends
  `emailRedirectTo` `/auth/confirm?next=<path>`, and the template links to
  `{{ .RedirectTo }}&token_hash=...&type=email`.
- Confirmed on the running stack (2026-12-04): the email link carries
  `next` and lands back on `/dashboard`, so the redirect allow-list in
  `config.jsonc` accepts `/auth/confirm` with a query string unchanged.
- Tests: API 12 (each bad token 401, public routes, `/chat` and
  `/conversations/{id}`, CORS); the DB-backed API tests override
  `current_user`. Web unit 2 (token in `request` and `/chat`). End-to-end:
  a `setup` project signs in once and saves `storageState`; the sign-in
  spec starts signed out and adds the redirect-and-return test and the
  redirect after sign out. The stub server keeps the real token check.
- Vitest now sets placeholder `NEXT_PUBLIC_SUPABASE_*` values: without
  them the browser client throws before any `fetch`, which failed 25
  existing unit tests.

Step 3 (ownership of attempts), issue #64:
- Migration 0013 adds `attempt.user_id` (existing rows get the nil uuid;
  the default is then dropped) with `attempt_user_idx`.
- `attempts.attempt_row` filters by `id AND user_id`, and `start`,
  `load`, `answer`, `submit` and `results` take the student's id, so
  another student's attempt is a 404 on every attempt route.
- Difference from the issue: the results page replaced every error with
  "These results could not be loaded." It now shows the API's message,
  like the other pages, so student B sees "No attempt with this id."
- Tests: API 4 (owner saved, B gets 404 on read, answer, submit and
  results, B changes nothing; nil owner after 0013). Checked that the
  ownership tests fail with the filter removed. End-to-end: a second
  saved session (`STUDENT_B`) opens student A's results URL.
- Until step 4, submitting still adds to the shared `objective_mastery`.

Step 4 (ownership of the remaining tables), issue #66:
- Migration 0014 adds `user_id` to `conversation` and `exercise_session`
  (indexed) and to `flight_test_checklist` and `objective_mastery`
  (primary key `(user_id, objective_id)`); existing rows get the nil uuid.
- Every query on those tables takes the student's id. Shared content
  joins student rows with the filter in the `ON` clause, so items the
  student hasn't touched still appear. `attempts.ITEMS` matches
  `objective_mastery` on the attempt's own `user_id`.
- `/chat` checks a `conversation_id` in a dependency, `own_conversation`:
  raising inside the streaming endpoint returned 200 with an empty body
  (FastAPI 0.164, reproduced), while a dependency runs before streaming
  starts. An unknown `conversation_id` is now a 404 too; before, `/chat`
  created a conversation with that id.
- Tests: API 7 (B gets 404 for A's conversation on read and `/chat`, and
  for A's session on read and answer; B's progress and checklist start
  empty and B can't rate A's objective; results show their own student's
  confidence; nil owners after 0014). Each fails with its filter removed;
  the results test first passed without its filter (the confidence shown
  depended on row order), so it also checks the review isn't doubled.
  End-to-end: B's dashboard shows the empty state after A's quiz, and
  fails with the progress filter removed.

Step 5 (docs), issue #68:
- README: `uv run seed` (a fresh clone had no quiz questions without it),
  `supabase status -o env` for both `.env` files, signing in at
  `/sign-in` through Mailpit, claiming old rows in all five tables, and
  what `npm run e2e` needs.
- Plan 07's Accounts and Data access sections describe what was built.
- The deferred accounts tests in plans 03, 04 and 06 now name the tests
  that cover them.
- Difference from the plan: sign out is on the home page only (step 1),
  not in the header of every signed-in page.

All five steps are done.

## Out of scope

- Instructor access, sharing and consent (needs its own plan).
- Account deletion and data export.
- Passwords, social sign-in and multi-factor authentication.
- A hosted Supabase project and deployment (the hosting decision; see
  plan 09).
- Row Level Security: the browser never talks to the app database
  (plan 07), so the API's `user_id` filters are the access control.

## Versions checked (2026-12-03)

Against current documentation (Supabase guides and CLI source, PyJWT
docs, the Next.js docs in `node_modules`) and the package registries:

| Package | Version | Used for |
|---|---|---|
| Supabase CLI | 3.5.0 | Local stack; `[local_smtp]` (was `[inbucket]`), Mailpit on 54324; `sb_publishable_` and `sb_secret_` keys; `signing_keys_path` |
| `@supabase/ssr` | 0.12.7 | `createBrowserClient`, `createServerClient` |
| `@supabase/supabase-js` | 2.120.0 | `signInWithOtp`, `verifyOtp({ token_hash, type })`, `signOut` |
| PyJWT | 2.15.1 | `PyJWKClient`, `jwt.decode` with ES256, audience and issuer |
| Next.js | 16.4.6 | `proxy.ts` (formerly Middleware) |

Step 1 confirms on the running stack that user tokens carry
`alg: ES256` and the expected `iss` and `aud` before step 2 relies on
them.

## Done when

All met (2026-12-09):

- [x] A student signs in with a magic link and signs out.
- [x] Signed-out visitors can open only the public pages and API routes.
- [x] No student can read or change another student's records, shown by
  the two-user tests.
- [x] Every deferred accounts test from plans 03, 04, 06 and 07 passes.
