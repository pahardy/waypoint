"""Supabase access-token checks for the API's protected routes."""

import os
from collections.abc import Callable
from functools import cache
from typing import Annotated, Any
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

KeyLookup = Callable[[str], Any]

bearer = HTTPBearer(auto_error=False)


def issuer() -> str:
    """The Supabase Auth issuer, from SUPABASE_URL."""
    return f"{os.environ['SUPABASE_URL']}/auth/v1"


@cache
def jwks_client() -> jwt.PyJWKClient:
    """The stack's JWKS, fetched once and cached by PyJWKClient."""
    return jwt.PyJWKClient(f"{issuer()}/.well-known/jwks.json")


def signing_key() -> KeyLookup:
    """How the key that signed a token is found."""
    return jwks_client().get_signing_key_from_jwt


def current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    key_for: Annotated[KeyLookup, Depends(signing_key)],
) -> UUID:
    """The signed-in student's id, from a valid bearer token. 401 otherwise."""
    if credentials is None:
        raise HTTPException(401, "Sign in again.")
    token = credentials.credentials
    try:
        claims = jwt.decode(
            token,
            key_for(token),
            algorithms=["ES256"],
            audience="authenticated",
            issuer=issuer(),
        )
    except jwt.PyJWTError:
        raise HTTPException(401, "Sign in again.")
    return UUID(claims["sub"])
