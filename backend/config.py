"""
LifeKey AI — Backend configuration.
Reads all secrets from environment variables / .env file.
Never hardcodes credentials.
"""
from __future__ import annotations

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # ── Google Gemini ─────────────────────────────────────────────────────────
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"   # fast + multimodal

    # ── Supabase ──────────────────────────────────────────────────────────────
    supabase_url: str = ""
    supabase_service_role_key: str = ""   # server-side writes — never expose
    supabase_anon_key: str = ""           # used to call /auth/v1/user for token verification
    # JWT secret — Supabase Dashboard → Settings → API → JWT Settings
    supabase_jwt_secret: str = ""

    # ── App ───────────────────────────────────────────────────────────────────
    app_env: str = "development"
    cors_origins: str = "http://localhost:5173"
    max_upload_size_mb: int = 20

    # ── OCR ───────────────────────────────────────────────────────────────────
    # Path to the Tesseract binary — override on Windows if not in PATH
    tesseract_cmd: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",")]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def is_gemini_configured(self) -> bool:
        return bool(self.gemini_api_key and self.gemini_api_key != "your_gemini_api_key_here")

    @property
    def is_supabase_configured(self) -> bool:
        return bool(
            self.supabase_url
            and self.supabase_service_role_key
            and "your-project" not in self.supabase_url
        )


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    # Startup log so you can confirm env vars loaded correctly
    import logging
    logging.getLogger("lifekey.config").info(
        "Settings loaded — supabase_url=%s jwt_secret_set=%s gemini_set=%s",
        s.supabase_url[:30] if s.supabase_url else "MISSING",
        bool(s.supabase_jwt_secret),
        bool(s.gemini_api_key),
    )
    return s
