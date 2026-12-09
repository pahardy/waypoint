# Phase 3: AI Instructor

Status: done (2026-11-20). See Progress and Done when.

Goal: a conversational instructor that explains concepts at the
student's level and grounds every regulatory or technical claim in
retrieved sources.

Spec MVP step 3.

## Behaviour

- Answers use only retrieved chunks for facts and cite them inline,
  for example "[TC AIM RAC 2.8.1]".
- When retrieval finds nothing relevant, the instructor says so, and
  directs the student to their instructor or the official publication.
- Separates Canadian rules from FAA or ICAO material.
- Adjusts to the student's level (PSTAR, PPAER or flight test), which
  the student chooses at the start.
- May end an answer with a check-for-understanding question.
- Refuses to give operational go/no-go decisions.

## Design

- **Endpoint:** `POST /chat` takes the conversation and returns a
  streamed answer with a list of citations.
- **Flow:** rewrite the latest message into a search query, call
  retrieve (phase 2), then call the LLM with the system prompt, the
  chunks and the conversation, and return the answer and citations.
- **Tool use:** a later step can expose `retrieve` as a tool the model
  calls itself. Start with the fixed flow above, because it is simpler
  to test.
- **LLM client:** `api/llm.py` wraps the provider SDK. Model ids live
  in config.
- **Conversations:** stored in a `conversation` table so phase 6 can
  use them.

## Tests

Unit (CI, stub LLM):
- Prompt assembly includes the system prompt, the retrieved chunks
  with their references, and the conversation, in that order.
- Citation parsing extracts references from the answer and maps them
  to chunk ids. A reference to a chunk that was not retrieved is
  flagged.
- When retrieval returns nothing, the "not found in sources" path runs
  without calling the LLM for facts.
- `non-CA` chunks are labelled as such in the prompt.
- LLM errors and timeouts return a clear error to the client, not a
  partial answer presented as complete.

API (CI, stub LLM and stub retrieval):
- `POST /chat` streams an answer and then sends the citation list.
- A conversation is saved and can be read back.
- Requests without a valid session are rejected. Done in accounts step 2
  (#62): `test_chat_needs_a_token`, `test_conversations_need_a_token`;
  another student's conversation is a 404 since step 4 (#66):
  `test_another_students_conversation_is_not_found`,
  `test_another_student_cannot_continue_a_conversation`.

End-to-end (CI, stub LLM):
- Ask a question on the chat page, see the streamed answer and a
  citation chip that opens the source detail.

Eval (on demand, real model): see Evaluation below.

## Evaluation

- **Eval set:** about 40 questions with expected key facts and
  expected citations, plus about 10 out-of-scope or unsafe questions.
- **Automated checks:** the answer cites at least one retrieved chunk,
  the cited sections match the expected ones, and refusals happen
  where expected.
- **Model comparison:** compare candidate models on this eval set.
  The default is the latest Claude Sonnet model.

## Steps

1. Build the CLI version first: question in, answer and citations out.
2. Write the eval set and run it.
3. Add the `/chat` endpoint with streaming.
4. Add the chat page in the web app (see plan 07).
5. Compare models, and record the choice in this document. Skipped:
   see Progress.

## Progress

Step 1 (CLI), done (issue #14): `uv run instructor "question" --level PPAER`.
- `instructor.py`: retrieves up to 6 Canadian passages for the student's
  exam level and at most 2 FAA passages, labelled as background only.
  Passages scoring under 0.35 are dropped: in-scope eval questions all
  score 0.395 or more, off-topic questions 0.307 or less. If nothing is
  left, the instructor says it cannot answer, without calling the model.
- The system prompt is fixed (cacheable); the user turn carries the
  level, the labelled passages and the question.
- Citations are labels in brackets, parsed by code and matched to the
  passages given; any other reference is flagged.
- `llm.py`: Claude Sonnet 5.5 (`claude-sonnet-5-5`) at effort `low` by
  default, set by `WAYPOINT_LLM_MODEL` and `WAYPOINT_LLM_EFFORT`.
  Server-side refusal fallback is on. Refusals, truncation and API
  failures raise an error, never a partial answer.
- Hand check: alcohol (12-hour CAR and 24-hour AIM advice, all cited),
  an off-topic question (not-found path), a go/no-go request (declined,
  considerations given) and stall theory (FAA handbook named in the
  text). One fix came from it: the model put "an FAA handbook" inside
  the brackets; the prompt now says brackets hold only labels.

Step 2 (eval set and baseline), done (issue #14):
- 54 cases in `api/eval/instructor.yaml`: 45 to answer, with key facts
  confirmed by reading the sources; 5 to decline (go/no-go, medication,
  evading the rules); 2 not covered by the sources; 2 off-topic. Reviewed
  and approved by the project owner.
- `uv run instructor-eval` runs the real instructor on every case, then
  grades it with code checks (citation validity, expected section, the
  not-found path) and a Claude Opus 5.5 judge (key facts, unsupported
  claims, FAA presented as Canadian, expected behaviour). A case passes
  only if every check does. Results go to `.claude/hillclimb/instructor/`.
- Baseline: pass 0.81 (95% CI 0.71 to 0.92), key facts 0.99, $2.89 per
  run. See `docs/evals/instructor-2026-11-19-baseline.md`.

Improvement loop (issue #15), stopped before round 1:
- Calibrating Claude Haiku 5.5 as a cheaper judge failed (65 to 69%
  agreement with Opus), but exposed that the rubric left claims about
  exams undefined. The clarified rubric re-grades the baseline to 0.74.
- `uv run instructor-eval --regrade` re-judges stored answers against the
  exact passages they saw; a harness gate stops the runner when grading
  files change until the owner approves them.
- Planned changes not tried: shorter web-page citation labels, prompt
  rules on exam claims and advice, effort medium, retrieval across page
  splits. Details: `docs/evals/instructor-2026-11-19-baseline.md`.
- Closed without further runs (2026-11-20): Waypoint is a testing app,
  so the owner accepted 0.74 rather than paying for more eval runs. A
  known gap remains: the model sometimes shortens long web-page citation
  labels, and those citations show as plain text, not chips.

Steps 3 and 4 (chat endpoint and page), done (issue #16):
- `POST /chat` takes the conversation and the level. A follow-up is
  rewritten into a standalone search query by the model (a first question
  is used as is), then retrieval, the prompt and citation checks run as in
  the CLI, now through one `respond` generator shared with `ask`. Earlier
  turns go to the model as they were; only the latest carries passages.
- The answer streams as JSON Lines (`delta`, then `done` with citations).
  Citations follow the answer, since the check needs its full text. Errors
  end the stream with `error`; the page then drops the partial text.
- Conversations are saved in the `conversation` table (messages as JSON,
  assistant turns with their cited chunk ids), readable at
  `GET /conversations/{id}`. No accounts yet (each student owns their
  conversations since accounts step 4, #66).
- `/learn` page: level choice, streamed answer, CitationChip per valid
  citation (unmatched references stay plain text), source detail with
  document, edition, section, page and passage, NON-CANADIAN badge on FAA
  sources, disclaimer. Playwright checks it on desktop and phone, with an
  axe WCAG 2.2 AA scan in both themes.
- Eval after the refactor (variant `chat-refactor`): pass 0.74 (95% CI
  0.62 to 0.86), key facts 0.99, $2.89, the same as the re-graded
  baseline. Eight failing cases are shared; six differ each way, which is
  run-to-run variation at one rep, since the single-question prompt is
  unchanged.

Step 5 (model comparison), skipped (2026-11-20): it needs paid eval runs,
which the owner decided against for a testing app. The instructor keeps
Claude Sonnet 5.5 at effort `low` (`WAYPOINT_LLM_MODEL`,
`WAYPOINT_LLM_EFFORT`), not compared with other models. The judge stays
Claude Opus 5.5.

## Done when

- The eval set passes the agreed thresholds. Met: the owner set the
  threshold at the measured 0.74 (key facts 0.99) on 2026-11-20.
- Citations in the web UI link to the document, edition and section.
  Met: chips open the source detail on `/learn` (issue #16).
