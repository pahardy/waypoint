from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from waypoint_api import sources
from waypoint_api.auth import signing_key
from waypoint_api.main import app, database

SUPABASE_URL = "http://127.0.0.1:54321"
STUDENT = UUID("11111111-2222-3333-4444-555555555555")
KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())


def token(key=KEY, **changes):
    """An ES256 access token like Supabase's, with any claims changed."""
    claims = {
        "sub": str(STUDENT),
        "aud": "authenticated",
        "iss": f"{SUPABASE_URL}/auth/v1",
        "exp": datetime.now(UTC) + timedelta(hours=1),
    } | changes
    return jwt.encode(claims, key, algorithm="ES256")


def bearer(value):
    return {"Authorization": f"Bearer {value}"}


@pytest.fixture
def client(monkeypatch):
    """A client whose tokens are checked against the test key."""
    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)
    app.dependency_overrides[signing_key] = lambda: lambda t: KEY.public_key()
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_a_valid_token_opens_a_protected_route(client):
    response = client.get("/exercises", headers=bearer(token()))
    assert response.status_code == 200


@pytest.mark.parametrize(
    "headers",
    [
        {},
        bearer(token(exp=datetime.now(UTC) - timedelta(minutes=1))),
        bearer(token(key=OTHER_KEY)),
        bearer(token(aud="anon")),
        bearer(token(iss="https://elsewhere.example/auth/v1")),
        bearer("not-a-token"),
    ],
    ids=["missing", "expired", "wrong-key", "wrong-audience", "wrong-issuer", "junk"],
)
def test_a_bad_token_gets_401(client, headers):
    response = client.get("/exercises", headers=headers)
    assert response.status_code == 401
    assert response.json() == {"detail": "Sign in again."}


def test_health_needs_no_token(client):
    assert client.get("/health").status_code == 200


def test_sources_needs_no_token(client, monkeypatch):
    monkeypatch.setattr(sources, "load", lambda conn: [])
    app.dependency_overrides[database] = lambda: None
    assert client.get("/sources").status_code == 200


def test_chat_needs_a_token(client):
    response = client.post(
        "/chat",
        json={"level": "PSTAR", "messages": [{"role": "user", "content": "Hi"}]},
    )
    assert response.status_code == 401


def test_conversations_need_a_token(client):
    response = client.get("/conversations/00000000-0000-0000-0000-000000000001")
    assert response.status_code == 401


def test_cors_allows_the_authorization_header(client):
    response = client.options(
        "/exercises",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )
    assert response.status_code == 200
