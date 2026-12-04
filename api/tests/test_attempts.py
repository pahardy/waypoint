import os
import random
from datetime import UTC, datetime, timedelta
from uuid import UUID

import psycopg
import pytest
from fastapi.testclient import TestClient

from waypoint_api.auth import current_user
from waypoint_api.exams import PSTAR
from waypoint_api.main import app, clock, database, question_rng
from waypoint_api.migrate import apply_migrations
from waypoint_api.seed import seed

START = datetime(2026, 11, 23, 12, 0, tzinfo=UTC)


class Clock:
    """A clock the test moves by hand."""

    def __init__(self):
        self.now = START

    def __call__(self):
        return self.now


@pytest.fixture
def db_url():
    """A migrated, seeded test database."""
    admin_url = os.environ["DATABASE_URL"]
    with psycopg.connect(admin_url, autocommit=True) as admin:
        admin.execute("DROP DATABASE IF EXISTS waypoint_attempts_test")
        admin.execute("CREATE DATABASE waypoint_attempts_test")
    url = psycopg.conninfo.make_conninfo(admin_url, dbname="waypoint_attempts_test")
    apply_migrations(url)
    seed(url)
    yield url
    with psycopg.connect(admin_url, autocommit=True) as admin:
        admin.execute("DROP DATABASE waypoint_attempts_test WITH (FORCE)")


@pytest.fixture
def time():
    return Clock()


@pytest.fixture
def client(db_url, time):
    def test_database():
        with psycopg.connect(db_url) as conn:
            yield conn

    app.dependency_overrides[database] = test_database
    app.dependency_overrides[current_user] = lambda: UUID(int=1)
    app.dependency_overrides[clock] = lambda: time()
    app.dependency_overrides[question_rng] = lambda: random.Random(0)
    yield TestClient(app)
    app.dependency_overrides.clear()


def answer_key(db_url, attempt):
    """The correct choice for each position, read from the database."""
    with psycopg.connect(db_url) as conn:
        answers = dict(conn.execute("SELECT id, answer_index FROM question"))
    return [answers[q["question_id"]] for q in attempt["questions"]]


def start(client, kind, objective_id=None):
    return start_exam(client, "PSTAR", kind, objective_id)


def start_exam(client, exam, kind, objective_id=None):
    body = {"exam": exam, "kind": kind, "objective_id": objective_id}
    response = client.post("/attempts", json=body)
    assert response.status_code == 201
    return response.json()


def answer(client, attempt, position, chosen_index):
    return client.post(
        f"/attempts/{attempt['id']}/answers",
        json={"position": position, "chosen_index": chosen_index},
    )


# Exam info


def test_exam_info_names_unverified_facts_and_lists_topics(client):
    info = client.get("/exams/PSTAR").json()
    assert (info["question_count"], info["pass_percent"]) == (50, 90)
    assert info["unverified"] == ["time_limit_s"]
    assert len(info["topics"]) == 14
    assert sum(t["question_count"] for t in info["topics"]) == 185


# Starting


def test_quiz_has_ten_official_questions_and_no_answers(client):
    response = client.post("/attempts", json={"exam": "PSTAR", "kind": "quiz"})
    attempt = response.json()
    assert len(attempt["questions"]) == 10
    assert attempt["deadline"] is None
    assert {q["origin"] for q in attempt["questions"]} == {"official"}
    assert "answer_index" not in response.text


def test_topic_quiz_uses_only_that_topic(client):
    attempt = start(client, "quiz", "pstar.regulations.014")
    assert len(attempt["questions"]) == 5
    assert {q["objective_id"] for q in attempt["questions"]} == {
        "pstar.regulations.014"
    }


def test_mock_has_fifty_distinct_questions_and_a_deadline(client):
    attempt = start(client, "mock")
    ids = [q["question_id"] for q in attempt["questions"]]
    assert len(ids) == len(set(ids)) == 50
    deadline = datetime.fromisoformat(attempt["deadline"])
    assert deadline == START + timedelta(seconds=PSTAR.time_limit_s)


def test_retired_questions_are_never_chosen(client, db_url):
    with psycopg.connect(db_url) as conn:
        conn.execute(
            "UPDATE question SET status = 'retired'"
            " WHERE objective_id = 'pstar.regulations.014'"
        )
    body = {"exam": "PSTAR", "kind": "quiz", "objective_id": "pstar.regulations.014"}
    assert client.post("/attempts", json=body).status_code == 422


# Answering and submitting


def test_round_trip_scores_a_perfect_quiz(client, db_url):
    attempt = start(client, "quiz")
    for position, correct in enumerate(answer_key(db_url, attempt)):
        assert answer(client, attempt, position, correct).status_code == 204
    submitted = client.post(f"/attempts/{attempt['id']}/submit").json()
    assert (submitted["correct"], submitted["total"], submitted["passed"]) == (
        10,
        10,
        True,
    )
    assert sum(t["total"] for t in submitted["topics"]) == 10
    assert all(item["correct"] for item in submitted["review"])
    assert client.get(f"/attempts/{attempt['id']}/results").json() == submitted


def test_answers_can_be_changed_before_submission(client, db_url):
    attempt = start(client, "quiz")
    correct = answer_key(db_url, attempt)[0]
    answer(client, attempt, 0, (correct + 1) % 4)
    answer(client, attempt, 0, correct)
    results = client.post(f"/attempts/{attempt['id']}/submit").json()
    assert results["correct"] == 1


def test_answer_one_second_after_the_limit_is_refused(client, db_url, time):
    attempt = start(client, "mock")
    key = answer_key(db_url, attempt)
    time.now = START + timedelta(seconds=PSTAR.time_limit_s - 1)
    assert answer(client, attempt, 0, key[0]).status_code == 204
    time.now = START + timedelta(seconds=PSTAR.time_limit_s + 1)
    assert answer(client, attempt, 1, key[1]).status_code == 409
    results = client.post(f"/attempts/{attempt['id']}/submit").json()
    assert results["correct"] == 1


def test_an_empty_attempt_scores_zero(client):
    attempt = start(client, "mock")
    results = client.post(f"/attempts/{attempt['id']}/submit").json()
    assert (results["correct"], results["total"], results["passed"]) == (0, 50, False)
    assert results["outcome"] == "fail"


def test_no_answers_after_submission(client):
    attempt = start(client, "quiz")
    client.post(f"/attempts/{attempt['id']}/submit")
    assert answer(client, attempt, 0, 0).status_code == 409


def test_a_choice_outside_the_question_is_refused(client):
    attempt = start(client, "quiz")
    assert answer(client, attempt, 0, 4).status_code == 409
    assert answer(client, attempt, 10, 0).status_code == 409


def test_results_wait_for_submission(client):
    attempt = start(client, "quiz")
    assert client.get(f"/attempts/{attempt['id']}/results").status_code == 409


def test_unknown_attempt_is_not_found(client):
    unknown = "00000000-0000-0000-0000-000000000000"
    assert client.get(f"/attempts/{unknown}").status_code == 404
    assert client.post(f"/attempts/{unknown}/submit").status_code == 404


# PPAER practice questions (generated)


def review_all_generated(db_url):
    with psycopg.connect(db_url) as conn:
        conn.execute("UPDATE question SET status = 'reviewed' WHERE exam = 'PPAER'")


def test_drafts_are_not_used_until_reviewed(client, db_url):
    with psycopg.connect(db_url) as conn:
        conn.execute("UPDATE question SET status = 'draft' WHERE exam = 'PPAER'")
    assert client.get("/exams/PPAER").json()["topics"] == []
    body = {"exam": "PPAER", "kind": "quiz"}
    assert client.post("/attempts", json=body).status_code == 422


def test_generated_questions_come_back_as_generated(client, db_url):
    review_all_generated(db_url)
    response = client.post("/attempts", json={"exam": "PPAER", "kind": "quiz"})
    attempt = response.json()
    assert len(attempt["questions"]) == 10
    assert {q["origin"] for q in attempt["questions"]} == {"generated"}
    assert "answer_index" not in response.text
    results = client.post(f"/attempts/{attempt['id']}/submit").json()
    assert {item["origin"] for item in results["review"]} == {"generated"}


def add_ppaer_bank(db_url, per_subject=25):
    """Reviewed practice questions, `per_subject` for each PPAER subject;
    the correct answer is always choice 0."""
    with psycopg.connect(db_url) as conn:
        conn.execute("UPDATE question SET status = 'retired' WHERE exam = 'PPAER'")
        conn.execute(
            """
            INSERT INTO document (id, title, publisher, edition, published,
                                  retrieved_on, jurisdiction, url, sha256)
            VALUES ('tc-aim', 'TC AIM', 'TC', '2026-1', '2026', '2026-11-01',
                    'CA', 'https://tc.canada.ca', 'x')
            ON CONFLICT DO NOTHING
            """
        )
        conn.execute(
            """
            INSERT INTO chunk (id, document_id, section_ref, heading_path, page,
                               text, token_count, embedding_model, embedding)
            VALUES ('tc-aim:x:0', 'tc-aim', 'MET 3.9', '{MET}', 1,
                    'Passage text.', 3, 'voyage-4-large',
                    array_fill(0, ARRAY[1024])::vector)
            ON CONFLICT DO NOTHING
            """
        )
        conn.execute(
            """
            INSERT INTO question (id, exam, objective_id, stem, choices,
                                  answer_index, explanation, source,
                                  source_chunk_id, origin, status)
            SELECT 'test.' || o.id, 'PPAER', o.id, 'Stem', '["a","b","c","d"]',
                   0, 'Because.', 'tc-aim', 'tc-aim:x:0', 'generated', 'reviewed'
            FROM (SELECT o.*, row_number() OVER (PARTITION BY subject ORDER BY id) n
                  FROM objective o WHERE exam = 'PPAER') o
            WHERE n <= %s
            """,
            (per_subject,),
        )


def subject_of(db_url, attempt):
    with psycopg.connect(db_url) as conn:
        subjects = dict(conn.execute("SELECT id, subject FROM objective"))
    return [subjects[q["objective_id"]] for q in attempt["questions"]]


def test_ppaer_mock_round_trip_gives_a_partial_pass(client, db_url):
    add_ppaer_bank(db_url)
    attempt = start_exam(client, "PPAER", "mock")
    subjects = subject_of(db_url, attempt)
    assert len(subjects) == 100
    assert {s: subjects.count(s) for s in set(subjects)} == {
        "air-law": 25,
        "navigation": 25,
        "meteorology": 25,
        "aeronautics": 25,
    }
    deadline = datetime.fromisoformat(attempt["deadline"])
    assert deadline == START + timedelta(hours=3)
    for position, subject in enumerate(subjects):
        answer(client, attempt, position, 1 if subject == "meteorology" else 0)

    results = client.post(f"/attempts/{attempt['id']}/submit").json()
    assert (results["correct"], results["outcome"], results["passed"]) == (
        75,
        "partial",
        False,
    )
    by_subject = {s["subject"]: s for s in results["subjects"]}
    assert by_subject["meteorology"]["supplementary"] == "PAMET"
    assert not by_subject["meteorology"]["passed"]
    assert by_subject["navigation"] == {
        "subject": "navigation",
        "correct": 25,
        "total": 25,
        "passed": True,
        "supplementary": None,
    }


def test_ppaer_mock_needs_25_reviewed_questions_per_subject(client, db_url):
    add_ppaer_bank(db_url, per_subject=24)
    body = {"exam": "PPAER", "kind": "mock"}
    assert client.post("/attempts", json=body).status_code == 422


def test_a_quiz_has_no_partial_pass(client, db_url):
    add_ppaer_bank(db_url)
    attempt = start_exam(client, "PPAER", "quiz")
    for position in range(len(attempt["questions"])):
        answer(client, attempt, position, 0)
    results = client.post(f"/attempts/{attempt['id']}/submit").json()
    assert results["outcome"] == "pass"
    assert all(s["supplementary"] is None for s in results["subjects"])


# Question review: explanations and sources


def test_explanations_and_sources_wait_for_submission(client, db_url):
    add_ppaer_bank(db_url)
    for exam in ("PSTAR", "PPAER"):
        started = client.post("/attempts", json={"exam": exam, "kind": "quiz"})
        loaded = client.get(f"/attempts/{started.json()['id']}")
        for hidden in ("explanation", "references", "Because.", "Passage text."):
            assert hidden not in started.text
            assert hidden not in loaded.text


def test_pstar_review_gives_the_tp11919_references(client):
    attempt = start(client, "quiz")
    review = client.post(f"/attempts/{attempt['id']}/submit").json()["review"]
    assert all(item["references"] for item in review)
    assert all(item["explanation"] is None for item in review)
    assert all(item["source"] is None for item in review)


def test_ppaer_review_gives_the_explanation_and_cited_passage(client, db_url):
    add_ppaer_bank(db_url)
    attempt = start_exam(client, "PPAER", "quiz")
    review = client.post(f"/attempts/{attempt['id']}/submit").json()["review"]
    assert all(item["explanation"] == "Because." for item in review)
    source = review[0]["source"]
    assert (source["label"], source["document_title"], source["text"]) == (
        "TC AIM MET 3.9",
        "TC AIM",
        "Passage text.",
    )
    assert source["edition"] == "2026-1"


# Progress


def mastery_rows(db_url):
    """Each objective's (correct, seen, last_seen_at)."""
    with psycopg.connect(db_url) as conn:
        rows = conn.execute(
            "SELECT objective_id, correct, seen, last_seen_at FROM objective_mastery"
        )
        return {r[0]: r[1:] for r in rows}


def test_submitting_records_only_the_objectives_covered(client, db_url):
    attempt = start(client, "quiz", "pstar.regulations.014")
    for position, correct in enumerate(answer_key(db_url, attempt)[:3]):
        answer(client, attempt, position, correct)
    client.post(f"/attempts/{attempt['id']}/submit")
    assert mastery_rows(db_url) == {"pstar.regulations.014": (3, 5, START)}


def test_submitting_twice_counts_once(client, db_url):
    attempt = start(client, "quiz", "pstar.regulations.014")
    client.post(f"/attempts/{attempt['id']}/submit")
    client.post(f"/attempts/{attempt['id']}/submit")
    assert mastery_rows(db_url) == {"pstar.regulations.014": (0, 5, START)}


def test_later_attempts_add_to_the_counts(client, db_url, time):
    first = start(client, "quiz", "pstar.regulations.014")
    client.post(f"/attempts/{first['id']}/submit")
    time.now = START + timedelta(days=1)
    second = start(client, "quiz", "pstar.regulations.014")
    answer(client, second, 0, answer_key(db_url, second)[0])
    client.post(f"/attempts/{second['id']}/submit")
    assert mastery_rows(db_url) == {"pstar.regulations.014": (1, 10, time.now)}


def test_a_mock_records_every_objective_it_covered(client, db_url):
    attempt = start(client, "mock")
    client.post(f"/attempts/{attempt['id']}/submit")
    rows = mastery_rows(db_url)
    assert set(rows) == {q["objective_id"] for q in attempt["questions"]}
    assert sum(seen for _, seen, _ in rows.values()) == 50
    assert sum(correct for correct, _, _ in rows.values()) == 0


def test_progress_shows_a_weak_objective_with_its_reason(client, db_url):
    attempt = start(client, "quiz", "pstar.regulations.014")
    for position, correct in enumerate(answer_key(db_url, attempt)[:2]):
        answer(client, attempt, position, correct)
    client.post(f"/attempts/{attempt['id']}/submit")
    progress = client.get("/progress/PSTAR").json()
    assert progress["subjects"] == [
        {"subject": "regulations", "correct": 2, "seen": 5, "percent": 40}
    ]
    (weak,) = progress["weak"]
    assert weak["objective_id"] == "pstar.regulations.014"
    assert weak["reason"] == "2 of 5 correct (40%), below the 90% pass mark"
    assert progress["recommendations"] == [weak]


def test_progress_is_per_exam(client, db_url):
    attempt = start(client, "quiz", "pstar.regulations.014")
    client.post(f"/attempts/{attempt['id']}/submit")
    progress = client.get("/progress/PPAER").json()
    assert progress["pass_percent"] == 60
    assert {s["subject"] for s in progress["subjects"]} == {
        "air-law",
        "navigation",
        "meteorology",
        "aeronautics",
    }
    assert all(s["seen"] == 0 and s["percent"] is None for s in progress["subjects"])
    assert progress["weak"] == []
    assert progress["recommendations"] == []


def test_progress_for_an_exam_without_questions_is_refused(client):
    assert client.get("/progress/FLIGHT_TEST").status_code == 422


def rate(client, objective_id, confidence):
    return client.put(
        f"/objectives/{objective_id}/confidence", json={"confidence": confidence}
    )


def test_a_rating_can_be_set_changed_and_cleared(client, db_url):
    attempt = start(client, "quiz", "pstar.regulations.014")
    results = client.post(f"/attempts/{attempt['id']}/submit").json()
    assert results["topics"][0]["confidence"] is None
    for confidence in ("high", "low", None):
        assert rate(client, "pstar.regulations.014", confidence).status_code == 204
        topics = client.get(f"/attempts/{attempt['id']}/results").json()["topics"]
        assert topics[0]["confidence"] == confidence


def test_a_low_rating_shows_on_progress(client, db_url):
    attempt = start(client, "quiz", "pstar.regulations.014")
    for position, correct in enumerate(answer_key(db_url, attempt)):
        answer(client, attempt, position, correct)
    client.post(f"/attempts/{attempt['id']}/submit")
    assert client.get("/progress/PSTAR").json()["weak"] == []
    rate(client, "pstar.regulations.014", "low")
    (weak,) = client.get("/progress/PSTAR").json()["recommendations"]
    assert weak["reason"] == "5 of 5 correct (100%); rated low confidence"


def test_rating_an_unanswered_objective_is_not_found(client):
    assert rate(client, "pstar.regulations.014", "low").status_code == 404


def test_an_unknown_rating_is_refused(client):
    attempt = start(client, "quiz", "pstar.regulations.014")
    client.post(f"/attempts/{attempt['id']}/submit")
    assert rate(client, "pstar.regulations.014", "very low").status_code == 422


def test_the_web_app_may_send_a_rating(client):
    preflight = client.options(
        "/objectives/pstar.regulations.014/confidence",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert preflight.status_code == 200


# Ownership

STUDENT_A = UUID(int=1)
STUDENT_B = UUID(int=2)


def signed_in_as(student):
    app.dependency_overrides[current_user] = lambda: student


def test_an_attempt_is_saved_with_its_student(client, db_url):
    attempt = start(client, "quiz")
    with psycopg.connect(db_url) as conn:
        (owner,) = conn.execute(
            "SELECT user_id FROM attempt WHERE id = %s", (attempt["id"],)
        ).fetchone()
    assert owner == STUDENT_A


def test_another_students_attempt_is_not_found(client):
    attempt = start(client, "quiz")
    path = f"/attempts/{attempt['id']}"
    signed_in_as(STUDENT_B)
    responses = [
        client.get(path),
        answer(client, attempt, 0, 0),
        client.post(f"{path}/submit"),
        client.get(f"{path}/results"),
    ]
    assert [r.status_code for r in responses] == [404] * 4
    assert {r.json()["detail"] for r in responses} == {"No attempt with this id."}


def test_another_student_changes_nothing(client):
    attempt = start(client, "quiz")
    signed_in_as(STUDENT_B)
    answer(client, attempt, 0, 0)
    client.post(f"/attempts/{attempt['id']}/submit")
    signed_in_as(STUDENT_A)
    mine = client.get(f"/attempts/{attempt['id']}").json()
    assert mine["submitted_at"] is None
    assert mine["questions"][0]["chosen_index"] is None


def test_another_student_starts_with_empty_progress(client):
    attempt = start(client, "quiz", "pstar.regulations.014")
    client.post(f"/attempts/{attempt['id']}/submit")
    rate(client, "pstar.regulations.014", "low")
    signed_in_as(STUDENT_B)
    progress = client.get("/progress/PSTAR").json()
    assert all(s["seen"] == 0 for s in progress["subjects"])
    assert progress["weak"] == []
    assert rate(client, "pstar.regulations.014", "high").status_code == 404


def test_results_show_their_own_students_confidence(client):
    attempt = start(client, "quiz", "pstar.regulations.014")
    client.post(f"/attempts/{attempt['id']}/submit")
    rate(client, "pstar.regulations.014", "low")
    signed_in_as(STUDENT_B)
    other = start(client, "quiz", "pstar.regulations.014")
    client.post(f"/attempts/{other['id']}/submit")
    rate(client, "pstar.regulations.014", "high")
    signed_in_as(STUDENT_A)
    results = client.get(f"/attempts/{attempt['id']}/results").json()
    assert len(results["review"]) == len(attempt["questions"])
    assert results["topics"][0]["confidence"] == "low"
