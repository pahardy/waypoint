# Waypoint

**Canadian Pilot Training & Exam Preparation**

Waypoint is an AI-powered study companion for people working toward a
Canadian Private Pilot Licence -- Aeroplane (PPL-A). It helps students
prepare for:

- **PSTAR** -- the Student Pilot Permit examination
- **PPAER** -- the PPL-A written examination (Air Law, Navigation,
  Meteorology, Aeronautics -- General Knowledge)
- **The PPL-A flight test** -- its knowledge and procedural components

Planned capabilities include a source-cited knowledge base built from
Transport Canada material, an AI instructor, practice quizzes and mock
exams, scenario-based oral questioning, a flight-test study companion,
and progress tracking.

Waypoint is an educational aid. It does not replace flight instruction,
an authorized flight examiner, current Transport Canada publications, or
a pilot's operational responsibilities.

## Built with Claude

This project is being created with **Claude** (Anthropic's AI model),
using Claude Code. Claude writes code, documentation and research plans
from the project specification and tracked issues.

## How it is built

```
Browser ── Next.js web app (web/)
               │ JSON over HTTPS
           FastAPI backend (api/) ──── LLM provider
               │
           PostgreSQL + pgvector
               ▲
           Ingestion CLI (ingest/) ◄── Transport Canada and other
                                       federal documents (data/, not in git)
```

| Part | Technology |
|---|---|
| Web app | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| API | Python 3.14, FastAPI, managed with `uv` |
| Database | PostgreSQL 17 with pgvector: the local Supabase stack's database, and one hosted Supabase project (`docs/plans/09-hosting.md`) |
| Ingestion | Python CLI: httpx for downloads, PyMuPDF for PDF parsing |
| AI | Claude (Sonnet 5.5 by default, `WAYPOINT_LLM_MODEL`) for instruction, question drafting and rubric feedback; Voyage AI embeddings |
| Tests and CI | pytest, Vitest, Playwright; GitHub Actions on every push |

Design principles:
- **Grounded answers.** Documents are split into chunks that keep their
  edition and section number. The instructor answers from retrieved
  chunks and cites them. FAA material is tagged non-Canadian and never
  cited for Canadian rules.
- **Deterministic rules in code.** Scoring, exam timing, pass marks and
  progress calculations are plain code with tests, never left to the
  LLM.
- **Curriculum from official guides.** Learning objectives are
  extracted from TP 11919 (PSTAR), TP 12880 (PPAER) and TP 13723
  (flight test), and every quiz, exercise and recommendation links back
  to them.
- **Sources stay out of git.** The repository is public, so downloaded
  documents live only in `data/` and the database. No NAV CANADA
  documents or commercial textbooks are used.
- **Small, tested increments.** Each step ends with passing tests in CI.

Build phases:

| Phase | Delivers | Status |
|---|---|---|
| 0 | Project skeleton: API, web app, database, CI | Done |
| 1 | Document acquisition and 650 curriculum objectives | Done |
| 2 | Knowledge base: chunking, embeddings, retrieval API, measured retrieval quality | Done |
| 3 | AI instructor with citations | Done |
| 4 | Practice quizzes and timed mock exams | Done |
| 5 | Oral questioning and scenario exercises | Done |
| 6 | Progress tracking and study recommendations | Done |
| 7 | The website, built alongside phases 3 to 6 | Done |
| 8 | Accounts: magic-link sign-in, per-student records | Done |
| 9 | Hosted Supabase: Auth and the database | Done, except email sign-in (needs custom SMTP) |

## Project documents

- `CLAUDE.md` -- product specification and development sequence
- `docs/RESEARCH_PLAN.md` -- plan for identifying knowledge-base sources
- `docs/RESEARCH.md` -- source research results and decisions
- `docs/TECHNICAL_PLAN.md` -- architecture and phased development plan
  (phase details in `docs/plans/`)
- `docs/EMBEDDINGS.md` -- embedding model candidates for retrieval
- `docs/TESTING.md` -- testing approach (per-phase tests in each plan)
- `docs/BRANDING.md` -- brand, look and feel

## Running locally

Requires Docker, [uv](https://docs.astral.sh/uv/), Node.js 24 and the
Supabase CLI (`brew install supabase/tap/supabase`). The local Supabase
stack provides both sign-in and the database. Once, from the repo root,
make a signing key; then start the stack:

```
echo '[]' > supabase/signing_keys.json
supabase gen signing-key --algorithm ES256 --append
supabase start                             # Auth on :54321, Postgres on :54322
```

`supabase stop` keeps the data; `supabase db reset` deletes it, including
the knowledge base.

`supabase status -o env` prints the API URL and publishable key for
`api/.env` and `web/.env.local`.

In one terminal:

```
cd api
cp .env.example .env                       # SUPABASE_URL: the stack's API URL
export $(cat .env)
uv run migrate                             # after every pull that adds a migration
uv run seed                                # objectives and quiz questions
uv run fastapi dev src/waypoint_api/main.py   # http://localhost:8000
```

In another:

```
cd web
cp .env.example .env.local                 # add the Supabase publishable key
npm install
npm run dev                                # http://localhost:3000
```

Open http://localhost:3000/sign-in and enter any email address. Sign-in
emails never leave your machine: open Mailpit at http://127.0.0.1:54324
and follow the link. The first sign-in creates the account.

Before plan 09 step 3 the app database ran in Docker Compose. Its volume
(`waypoint_pgdata`) is kept, with the study records made there; plan 09
records how its knowledge base was copied into the stack.

### Using the hosted project

Auth and the database can also run on the hosted Supabase project
(`docs/plans/09-hosting.md`), with the API and web app still local. Put
its values in two git-ignored files:

| File | Values |
|---|---|
| `api/.env.hosted` | `DATABASE_URL` (Connect > Session pooler, port 5432), `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (for test sign-in links only), `VOYAGE_API_KEY`, `ANTHROPIC_API_KEY` |
| `web/.env.hosted` | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |

Start each app with them in the same command; variables set this way win
over `.env` files:

```
cd api && env $(grep -v -E '^#|^SUPABASE_SECRET_KEY' .env.hosted | xargs) uv run fastapi dev src/waypoint_api/main.py
cd web && env $(grep -v '^#' .env.hosted | xargs) npm run dev
```

The hosted knowledge base was copied from the local database with
`pg_dump` (plan 09, step 2). `ingest load`, which embeds again, adds or
refreshes a source.

Email sign-in on the hosted project doesn't work yet: it needs custom
SMTP (plan 09, step 1 findings). To test, make a sign-in link without
email (this also creates the account), then open the printed URL:

```
cd api
K=$(grep '^SUPABASE_SECRET_KEY=' .env.hosted | cut -d= -f2-)
U=$(grep '^SUPABASE_URL=' .env.hosted | cut -d= -f2-)
curl -s -X POST "$U/auth/v1/admin/generate_link" -H "apikey: $K" \
  -H "Content-Type: application/json" \
  -d '{"type":"magiclink","email":"student@example.com"}' |
  jq -r '"http://localhost:3000/auth/confirm?token_hash=\(.hashed_token)&type=email&next=/dashboard"'
```

Source documents and curriculum (downloads about 140 MB into `data/`):

```
cd ingest
uv run ingest fetch
uv run ingest objectives
```

Knowledge base (needs the database and a Voyage AI key):

```
cd ingest
cp .env.example .env                       # add VOYAGE_API_KEY
export $(cat .env)
uv run ingest chunk tc-aim
uv run ingest load tc-aim
uv run ingest search "What is the cruising altitude rule for VFR flight?"
```

Tests: `uv run pytest` in `api/` and `ingest/` (both need the database and `DATABASE_URL`),
`npm test` in `web/`, and `npm run e2e` in `web/` (needs the Supabase stack and
the seeded database in `DATABASE_URL`; it starts its own API with a stub model).
CI runs these on every push.
