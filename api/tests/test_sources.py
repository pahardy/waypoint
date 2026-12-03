import os

import psycopg
import pytest
from fastapi.testclient import TestClient

from waypoint_api.main import app, database
from waypoint_api.migrate import apply_migrations

DOCUMENTS = [
    (
        "faa-phak",
        "Pilot's Handbook",
        "FAA",
        "FAA-H-8083-25C",
        "FAA-H-8083-25C",
        "2023",
        "non-CA",
    ),
    (
        "tp13723",
        "Flight Test Guide",
        "TC",
        "TP 13723E",
        "Sixth edition",
        "2021-03",
        "CA",
    ),
    (
        "cars",
        "Canadian Aviation Regulations",
        "Justice",
        None,
        "Consolidated",
        "2026-06",
        "CA",
    ),
    (
        "faa-awh",
        "Aviation Weather Handbook",
        "FAA",
        "FAA-H-8083-28B",
        "FAA-H-8083-28B",
        "2026-04",
        "non-CA",
    ),
]


@pytest.fixture
def client():
    """A migrated test database with four documents, two CA and two non-CA."""
    admin_url = os.environ["DATABASE_URL"]
    with psycopg.connect(admin_url, autocommit=True) as admin:
        admin.execute("DROP DATABASE IF EXISTS waypoint_sources_test")
        admin.execute("CREATE DATABASE waypoint_sources_test")
    url = psycopg.conninfo.make_conninfo(admin_url, dbname="waypoint_sources_test")
    apply_migrations(url)
    with psycopg.connect(url) as conn:
        for doc in DOCUMENTS:
            conn.execute(
                "INSERT INTO document (id, title, publisher, tp_number, edition,"
                " published, retrieved_on, jurisdiction, url, sha256) VALUES"
                " (%s, %s, %s, %s, %s, %s, '2026-11-18', %s, 'https://example.ca', 'x')",
                doc,
            )

    def test_database():
        with psycopg.connect(url) as conn:
            yield conn

    app.dependency_overrides[database] = test_database
    yield TestClient(app)
    app.dependency_overrides.clear()
    with psycopg.connect(admin_url, autocommit=True) as admin:
        admin.execute("DROP DATABASE waypoint_sources_test WITH (FORCE)")


def test_sources_lists_canadian_documents_first_each_by_title(client):
    response = client.get("/sources")
    assert response.status_code == 200
    assert [s["id"] for s in response.json()] == [
        "cars",
        "tp13723",
        "faa-awh",
        "faa-phak",
    ]


def test_each_source_has_its_edition_dates_and_link(client):
    cars = client.get("/sources").json()[0]
    assert cars == {
        "id": "cars",
        "title": "Canadian Aviation Regulations",
        "publisher": "Justice",
        "tp_number": None,
        "edition": "Consolidated",
        "published": "2026-06",
        "retrieved_on": "2026-11-18",
        "jurisdiction": "CA",
        "url": "https://example.ca",
    }
