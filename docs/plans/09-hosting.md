# Phase 9: Hosted Supabase

Goal: one hosted Supabase project holds both Auth and the app database,
and the app runs against it.

Plan 07 step 5 left hosting open. The owner chose Supabase, and one
database: the app tables (knowledge base, curriculum, questions and
student records) move into the project's Postgres next to `auth.users`.
This replaces plan 08 decision 2 (two databases). Issue #70.

The web app and API still run on the developer's machine in this plan,
pointed at the hosted project. Supabase does not run Next.js or FastAPI,
so hosting them is the next decision (see Out of scope).

Supabase facts below were checked against the Supabase documentation on
2026-12-09. Facts that only a real project can show are checked in
step 1 and recorded under Progress.

## Decisions

Each is the simplest option that works; alternatives are noted where
they were close.

1. **pgvector: use the project's `vector` extension as is.** Supabase
   ships pgvector, and its docs show `vector` columns and HNSW indexes
   with `vector_cosine_ops`, which is all the app uses
   (`vector(1024)`, `chunk_embedding_idx`). Migration 0001 stays
   unchanged: `CREATE EXTENSION IF NOT EXISTS vector` puts it in the
   first schema on the search path. Supabase's own examples use
   `WITH SCHEMA extensions`; the difference is a security-advisor
   warning, not a fault, and changing an applied migration would make
   old and new databases differ. Step 1 records the Postgres and
   pgvector versions and the extension's schema.
2. **Turn the Data API off.** Supabase serves tables in `public` over
   REST, and the publishable key is public. Existing projects grant
   `anon` and `authenticated` on new `public` tables by default
   (Supabase is changing that default, but it applies only to new
   objects). Waypoint never uses the Data API: the browser calls only
   Auth, and the API talks to Postgres directly. With the Data API off,
   "none of the auto-generated REST endpoints respond, regardless of
   grants or RLS". It is one dashboard switch and no migration.
   Alternatives: a separate schema (every migration and query changes)
   or RLS with no policies (a migration per table, easy to miss on the
   next table). The local stack keeps its Data API; it only listens on
   localhost. The API's `user_id` filters remain the access control.
3. **No foreign keys to `auth.users` yet.** `user_id` stays a plain
   `uuid`. With foreign keys, the API tests (which use made-up user ids
   through `current_user` overrides) would need real users, and rows
   owned by the nil uuid (plan 08 decision 8) would break the
   constraint. Nothing deletes users yet. The foreign keys, with
   `ON DELETE CASCADE`, come with account deletion.
4. **Local development and CI use the local Supabase Postgres.**
   `compose.yaml` goes; `DATABASE_URL` becomes the stack's database
   (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`). Local,
   CI and hosted then run the same Postgres major version (17 in
   `supabase/config.jsonc`, against 18 in Compose today; no migration
   uses a Postgres 18 feature). CI's api and ingest jobs start only the
   database (`supabase db start`); the e2e job already starts the
   stack. Alternative: keep Compose, at the cost of a second Postgres
   and a version mismatch. This is step 3, after the hosted project
   works.
5. **The session pooler, for everything.** On the Free plan the direct
   connection (`db.<ref>.supabase.co:5432`) is IPv6 only. The shared
   pooler is IPv4 on every plan. Session mode (port 5432 on the pooler
   host) supports prepared statements; transaction mode (6543) does
   not, and psycopg prepares a query after it has run 5 times on one
   connection. `uv run migrate`, `uv run seed`, the ingest CLI and the
   API all use the session pooler URL. The user name is
   `postgres.<project-ref>`; the host comes from the dashboard's Connect
   dialog, since it can't be worked out from the region. The API host,
   when chosen, may need transaction mode; that plan revisits this.
6. **Copy the knowledge base, don't re-embed it.** `ingest load` would
   embed about 5,100 chunks again with Voyage AI (cost, and vectors that
   may differ slightly from those the retrieval evals measured). Instead
   copy the `document` and `chunk` rows from the local database with
   `pg_dump --data-only --table=document --table=chunk` and restore
   them into the hosted one. No foreign key points at them (questions
   keep their source chunk id as plain text), so the order against
   `uv run seed` doesn't matter. `ingest load` remains the way
   to add or refresh a source later.
7. **Auth settings match the local stack.**
   - Site URL `http://localhost:3000`; redirect allow-list
     `http://localhost:3000/auth/confirm`, the same entry that accepts
     `?next=` locally (plan 08, step 2). Wildcards are available if the
     query string is refused.
   - The magic-link template from `supabase/templates/magic_link.html`
     (`{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email`),
     pasted into the dashboard.
   - Signing keys: the API accepts only ES256 tokens. If the project's
     JWKS (`https://<ref>.supabase.co/auth/v1/.well-known/jwks.json`)
     is empty, it is still on the legacy HS256 secret: use "Migrate JWT
     secret", create an ECC (P-256) standby key, and rotate to it.
     Step 1 checks a real token's `alg`, `kid`, `iss`
     (`https://<ref>.supabase.co/auth/v1`) and `aud`
     (`authenticated`), as plan 08 step 1 did locally.
8. **Built-in email, owner only, for now.** Without custom SMTP the
   hosted project sends only to members of the organization's team,
   and at most 2 emails per hour. That is enough for the owner to sign
   in. Custom SMTP is needed before anyone else can sign in; it waits
   for the hosting plan, which brings a real Site URL.
9. **Hosted values stay on the developer's machine.** The hosted URL,
   publishable key and session pooler URL go in `api/.env` and
   `web/.env.local` (git-ignored); the database password in the owner's
   password manager. CI keeps using the local stack and holds no hosted
   secrets. Switching between local and hosted is a change of `.env`
   files only.
10. **The Free plan fits.** Checked limits:
    - Two active free projects per owner; Waypoint needs one.
    - 500 MB database size quota and a fixed 2 GB disk. The knowledge
      base is about 5,100 chunks of 1,024 floats (4 KB each) plus text
      and the HNSW index, well under the quota; step 2 records the real
      size. Bulk loads grow WAL, so restore in one go and check disk
      use afterwards.
    - A project with too little database activity over 7 days may be
      paused; it is restored from the dashboard. Acceptable for a test
      app; no keep-alive job.

## Steps

Each is one issue and leaves the app working.

1. **Create the project and smoke-test it.**
   - Create the project (Free plan, Canadian region if offered,
     otherwise the nearest). Turn the Data API off. Set the Auth
     settings and signing keys (decision 7).
   - `uv run migrate` and `uv run seed` against the session pooler URL.
   - Smoke test with the web app and API running locally against the
     project: sign in with a magic link sent to the owner's address,
     then open `/dashboard` (it calls the protected `GET /progress/{exam}`
     with that token) and take a quiz.
   - Record the Postgres and pgvector versions, the extension's schema,
     and the token's claims.
   - README: a short "Using the hosted project" section (which values
     go where).
2. **Copy the knowledge base.** `pg_dump` the `document` and `chunk`
   rows from the local database and restore them into the project.
   `/learn` answers with citations against the hosted database; record
   the database size.
3. **Local development and CI on the local Supabase Postgres.**
   Remove `compose.yaml`; point `DATABASE_URL` at the stack in the
   README, `.env.example` files, CI and `playwright.config.ts`. CI's api
   and ingest jobs use `supabase db start`. Copy the knowledge base
   into the local stack the same way as step 2; old local study records
   stay in the Compose volume, which is not deleted. Plans 02 and 07 and
   the README and plan 07 stop mentioning Postgres 18 and Docker
   Compose.

## Tests

Step 1 (manual, against the hosted project, recorded under Progress):
- The JWKS lists one EC key, and a user's token carries `alg: ES256`
  with that `kid`, the hosted `iss` and `aud: authenticated`.
- Sign in through the email link lands on `/dashboard`; signing out
  returns to `/`.
- `GET /progress/PPAER` with the token gets 200; without it, 401.
- A quiz can be started, answered and submitted, and its results load.
- The Data API refuses a request for an app table:
  `curl https://<ref>.supabase.co/rest/v1/attempt -H "apikey:
  <publishable key>"` does not return rows.
- `uv run migrate` a second time applies nothing.

Step 2 (manual):
- Row counts of `document` and `chunk` match the local database.
- `uv run ingest search "What is the cruising altitude rule for VFR
  flight?"` against the hosted database returns the same top chunks as
  locally.
- An instructor question through the CLI (`uv run instructor`) answers
  with citations. The `/learn` check moves to the hosting step with
  sign-in.

Step 3 (CI):
- All existing API, ingest, web unit and end-to-end tests pass on the
  local Supabase Postgres, including the migration tests, which create
  and drop their own database (check that the stack's `postgres` role
  may).

## Progress

Step 1 (create the project and smoke-test it), issue #72. Done, except
the sign-in part of the smoke test, which moves to the hosting step (owner's
call):
- Project `waypoint` (ref `cgewtwxofefhupekrnsl`), Free plan, region
  us-east-2. The owner kept it there rather than recreate it in
  ca-central-1.
- Checked on 2026-12-09:
  - Postgres 17.12 through the session pooler
    (`aws-0-us-east-2.pooler.supabase.com:5432`, user
    `postgres.<ref>`). The `postgres` role may create databases.
  - pgvector 0.8.2, installed by migration 0001 in `public` (search path
    `"$user", public, extensions`).
  - JWKS: one EC P-256 key, `alg: ES256`. No rotation was needed.
  - `uv run migrate` applied 0001 to 0014; a second run applied nothing.
    `uv run seed`: 650 objectives, 185 PSTAR and 100 PPAER questions.
    Database size 12 MB.
  - Data API off: `/rest/v1/attempt` and `/rest/v1/no_such_table` with
    the publishable key both get 503 `PGRST002` ("Could not query the
    database for the schema cache"), so a real table and a missing one
    look the same. With the Data API on, the same request reached
    Postgres and got "permission denied for table attempt": this new
    project did not grant `anon` on new tables, but the error confirmed
    the table name.
  - The API, run locally against the project, answers
    `GET /progress/PPAER` without a token, or with a bad one, with 401
    "Sign in again."
- Not done: signing in, a quiz against the hosted database, and checking
  a hosted token's claims. Found while trying:
  - A new user gets the **Confirm sign up** template, not Magic link,
    because hosted projects confirm email addresses (the local stack has
    `enable_confirmations: false`). Its default link goes to
    `https://<ref>.supabase.co/auth/v1/verify`.
  - The owner's mail provider opened that link 9 seconds after it was
    sent (`email_confirmed_at`, with no session or sign-in), which used
    the one-time token; the owner's click then failed as expired. Links
    to `localhost` are safe from such scanners, which is why local
    sign-in never hit this.
  - The dashboard would not let the owner edit the templates (Source
    greyed out), most likely because the project has no custom SMTP;
    the docs checked don't say so.
  - So decisions 7 and 8 change: the app's link
    (`{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email`) must
    go in both the Confirm sign up and the Magic link templates, and
    custom SMTP comes first. Both move to the hosting step, which starts
    with them and then runs the deferred sign-in checks.
  - One confirmed user exists in the project's `auth.users` from this
    attempt; it has never signed in.
- Difference from the plan: in `web/`, loading `.env.hosted` with
  `set -a` in a separate step was easy to miss (the dev server then used
  `.env.local` and the local stack). The README starts each app with
  `env $(...)` in one command instead.

Step 2 (copy the knowledge base), issue #74:
- Dumped from the local Compose database and restored into the hosted
  one, both with the `pgvector/pgvector:pg18` container's own tools:
  ```
  docker compose exec -T db pg_dump -U waypoint -d waypoint \
    --data-only --table=document --table=chunk > kb.sql
  docker compose exec -T -e HOSTED="<session pooler URL>" db \
    sh -c 'psql "$HOSTED" -v ON_ERROR_STOP=1 --single-transaction -q' < kb.sql
  ```
  The 70 MB dump restored in 18 seconds with no errors. Its `SET` lines
  all exist in Postgres 17; its `\restrict` lines need psql 18, hence
  the container's psql.
- Checked on 2026-12-09:
  - 11 documents and 5,098 chunks on both sides, all `voyage-4-large`.
    `chunk_embedding_idx` is valid.
  - Ids, texts and embeddings hash the same on both sides when ordered
    with `collate "C"`. Ordered by the default `en_US` collation the
    hashes differed: the two databases (`en_US.utf8` locally,
    `en_US.UTF-8` hosted) sort some ids differently, though the rows
    are the same. pgvector is 0.8.7 locally and 0.8.2 hosted; the
    vectors' text form matches.
  - Hosted database 86 MB (chunk 74 MB) of the 500 MB quota; WAL 144 MB
    of the 2 GB disk just after the restore.
  - `ingest search "What is the cruising altitude rule for VFR flight?"`
    returns the same five chunks with the same scores on both
    (top: TC AIM RAC 5.3, 0.629).
  - The instructor CLI against the hosted database answered that
    question citing TC AIM RAC 5.3, CAR 602.34 and TC AIM RAC 2.3.1.
- Running the CLIs here needs `SSL_CERT_FILE` and `REQUESTS_CA_BUNDLE`
  from the root `.env` (a TLS-inspecting proxy re-signs Voyage AI's
  certificate).

Step 3 (local development and CI on the local Supabase Postgres), issue
#76:
- `compose.yaml` removed. `DATABASE_URL` is now
  `postgresql://postgres:postgres@127.0.0.1:54322/postgres` in both
  `.env.example` files and CI. CI's api and ingest jobs install the CLI
  and run `supabase db start`; the e2e job uses the stack it already
  starts. `supabase db start` reads the whole config, so on a clean
  checkout it failed with `DbConfigLoadError: failed to read signing
  keys` (first CI run; reproduced in a fresh clone). The jobs write an
  empty `supabase/signing_keys.json` first; the database needs no key. No job runs `pgvector/pgvector:pg18` any more.
- The local stack's database matches the hosted one: Postgres 17.12 and
  pgvector 0.8.2. Its `postgres` role may create databases, which every
  DB-backed test does (each makes and drops its own, so the stack's
  `postgres` database is never touched by tests).
- The knowledge base was copied from the old Compose database the same
  way as step 2 (`docker compose exec ... pg_dump`, restored with the
  container's psql to `host.docker.internal:54322`), after `migrate` and
  `seed`. 11 documents, 5,098 chunks; the per-part checksums equal step
  2's. Retrieval gives the same five chunks and scores. The Compose
  volume `waypoint_pgdata` and its study records are kept; to reach it
  again, run `docker run` with the volume or restore `compose.yaml` from
  git history.
- Tests on the local stack (2026-12-09): API 243 passed, ingest 97, end
  to end 70 (desktop and phone, including sign-in through Mailpit and
  quizzes).
- The README's "claim old rows" note went: the nil-uuid rows stayed in
  the Compose volume.

## Out of scope

- Hosting the web app and API (the next decision). It brings a real
  Site URL and redirect URLs, custom SMTP with both email templates
  changed (see step 1 under Progress), the sign-in checks deferred from
  step 1, and maybe the transaction pooler.
- Moving existing local study records into the hosted database.
- Instructor access, account deletion (and with it the foreign keys of
  decision 3) and data export.
- Backups beyond what the Free plan includes.

## Versions checked (2026-12-09)

| Item | Version | Notes |
|---|---|---|
| Supabase CLI | 3.5.0 | `supabase db start` starts only Postgres |
| Local Supabase Postgres | 17 | `db.major_version` in `supabase/config.jsonc` |
| Compose Postgres (today) | 18 | `pgvector/pgvector:pg18`, removed in step 3 |
| psycopg | 3.3.9 | Prepares a query after 5 runs on one connection |
| Hosted Postgres, pgvector | Step 1 | Read from the project |

## Done when

All steps are done. Status on 2026-12-09:

- [ ] The owner signs in on the hosted project and takes a quiz, with
  the API reading and writing the hosted database. Deferred to the
  hosting step (#72): it needs custom SMTP and both email templates.
- [x] The instructor answers from the hosted knowledge base with
  citations (through the CLI, #74; `/learn` waits for sign-in).
- [x] The Data API serves no app table.
- [x] Local development and CI run on the local Supabase Postgres, and
  all tests pass.
