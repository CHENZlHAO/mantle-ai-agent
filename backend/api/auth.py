"""API authentication middleware."""
from __future__ import annotations

import os

from fastapi import Depends, HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

bearer_scheme = HTTPBearer(auto_error=False)

API_KEYS = set(
    os.getenv("API_KEYS", "dev-key-change-me").split(",")
)


def verify_api_key(
    credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
) -> str:
    """Validate Bearer token against configured API keys.

    Returns the validated key string on success.
    """
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if credentials.credentials not in API_KEYS:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid API key",
        )

    return credentials.credentials


# For endpoints that don't require auth (health, etc.), use optional auth
async def optional_api_key(
    credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
) -> str | None:
    if credentials is None:
        return None
    return credentials.credentials if credentials.credentials in API_KEYS else None
