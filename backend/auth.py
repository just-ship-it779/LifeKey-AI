"""
Supabase Auth middleware for FastAPI.

Verifies the Supabase JWT sent in the Authorization: Bearer <token> header
by calling Supabase's /auth/v1/user endpoint with the token — the same call
the Supabase JS client makes internally. This is reliable regardless of the
JWT algorithm, secret format, or SDK version.
"""
from __future__ import annotations

import logging
from typing import Optional

import httpx
from fastapi import HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

logger = logging.getLogger(__name__)
security = HTTPBearer(auto_error=False)


def verify_supabase_token(
    credentials: Optional[HTTPAuthorizationCredentials],
    supabase_url: str,
    supabase_anon_key: str,
    supabase_jwt_secret: str = "",
) -> str:
    """
    Validate the Bearer token and return the user UUID.

    Calls GET /auth/v1/user with the token — Supabase validates it server-side.
    Falls back to local HS256 / RS256 decode if the HTTP call fails.
    """
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header",
        )

    token = credentials.credentials

    # ── Strategy 1: Ask Supabase auth server via REST (always correct) ────────
    if supabase_url and supabase_anon_key:
        try:
            resp = httpx.get(
                f"{supabase_url.rstrip('/')}/auth/v1/user",
                headers={
                    "Authorization": f"Bearer {token}",
                    "apikey": supabase_anon_key,
                },
                timeout=8,
            )
            if resp.status_code == 200:
                data = resp.json()
                uid = data.get("id")
                if uid:
                    logger.debug("Token verified via /auth/v1/user — user: %s", uid)
                    return uid
            else:
                logger.debug(
                    "Supabase /auth/v1/user returned %s: %s",
                    resp.status_code,
                    resp.text[:200],
                )
        except Exception as exc:
            logger.debug("Supabase REST token verification failed: %s", exc)

    # ── Strategy 2: Local HS256 decode using JWT secret ───────────────────────
    if supabase_jwt_secret:
        try:
            from jose import jwt as jose_jwt
            payload = jose_jwt.decode(
                token,
                supabase_jwt_secret,
                algorithms=["HS256"],
                options={"verify_aud": False},
            )
            sub = payload.get("sub")
            if sub:
                logger.debug("Token verified via HS256 — user: %s", sub)
                return sub
        except Exception as exc:
            logger.debug("HS256 verification failed: %s", exc)

    # ── Strategy 3: RS256 via JWKS ────────────────────────────────────────────
    if supabase_url:
        try:
            from jose import jwt as jose_jwt
            jwks_resp = httpx.get(
                f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json",
                timeout=5,
            )
            jwks = jwks_resp.json()
            if jwks.get("keys"):
                payload = jose_jwt.decode(
                    token,
                    jwks,
                    algorithms=["RS256"],
                    options={"verify_aud": False},
                )
                sub = payload.get("sub")
                if sub:
                    logger.debug("Token verified via RS256 JWKS — user: %s", sub)
                    return sub
        except Exception as exc:
            logger.debug("RS256 JWKS verification failed: %s", exc)

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication failed. Please sign out and sign back in.",
    )


def get_current_user_id(
    credentials: HTTPAuthorizationCredentials = Security(security),
) -> str:
    from config import get_settings
    cfg = get_settings()

    if not cfg.is_supabase_configured:
        # Dev mode without Supabase — accept any token as pseudo user-id
        if credentials and credentials.credentials:
            return credentials.credentials[:36] or "dev-user"
        return "dev-user"

    return verify_supabase_token(
        credentials,
        cfg.supabase_url,
        cfg.supabase_anon_key,
        cfg.supabase_jwt_secret,
    )
