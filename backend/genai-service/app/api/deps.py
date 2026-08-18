"""
FastAPI Dependencies
====================
Shared dependencies injected into route handlers via FastAPI's Depends() system.

JWT Verification
----------------
The genai-service verifies the SAME JWT tokens issued by the auth-service.
Both services share the same jwt_secret (set in config).

Token flow:
  1. User logs in → auth-service issues JWT
  2. Frontend stores JWT in localStorage
  3. Frontend sends JWT as Bearer token on every request
  4. genai-service verifies the token using the shared secret
  5. No auth-service call needed — verification is local

This is a stateless, decentralized auth pattern. The auth-service is NOT
called on every request — only at login time. This keeps the genai-service
fast and independent.

JWT payload shape (from auth-service):
  { userId: str, email: str, name: str, picture: str }
"""

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel

from app.core.config import get_settings, Settings

# HTTPBearer reads the Authorization: Bearer <token> header.
# auto_error=True (default): returns 403 immediately if the header is absent.
bearer = HTTPBearer()


class CurrentUser(BaseModel):
    """Decoded JWT payload — represents the authenticated user."""
    userId: str
    email: str
    name: str
    picture: str = ""


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer),
    settings: Settings = Depends(get_settings),
) -> CurrentUser:
    """
    FastAPI dependency — verifies the JWT and returns the current user.

    Raises
    ------
    HTTPException 401
        If the token is expired or has an invalid signature.
    HTTPException 403
        If the Authorization header is missing (raised by HTTPBearer).

    Usage in a route:
        @router.get("/protected")
        async def my_route(user: CurrentUser = Depends(get_current_user)):
            return {"hello": user.name}
    """
    token = credentials.credentials
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
        return CurrentUser(
            userId=payload["userId"],
            email=payload["email"],
            name=payload["name"],
            picture=payload.get("picture", ""),
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired — please log in again.",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token.",
        )
