"""Environment-backed application configuration using Pydantic Settings."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]
DEFAULT_ENV_FILE = ROOT_DIR / ".env"


class Settings(BaseSettings):
    """Typed application settings loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_file=str(DEFAULT_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ScamShield API"
    app_version: str = "1.0.0"
    app_env: str = "development"
    log_level: str = "INFO"

    llm_provider: Literal["gemini", "openai_compatible"] = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_vision_model: str = ""

    openai_base_url: str = "https://api.openai.com/v1"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    demo_mode: str = "auto"

    database_url: str = "sqlite:///./scamshield.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    max_message_length: int = Field(default=5000, ge=100, le=20000)
    max_image_size_mb: int = Field(default=5, ge=1, le=20)
    llm_timeout_seconds: int = Field(default=45, ge=5, le=180)
    self_consistency_temperature: float = Field(default=0.4, ge=0.1, le=1.5)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def resolved_gemini_vision_model(self) -> str:
        return self.gemini_vision_model.strip() or self.gemini_model

    @property
    def max_image_bytes(self) -> int:
        return self.max_image_size_mb * 1024 * 1024

    @property
    def has_configured_api_key(self) -> bool:
        if self.llm_provider == "gemini":
            return bool(self.gemini_api_key.strip())
        return bool(self.openai_api_key.strip())

    @property
    def is_demo_mode(self) -> bool:
        mode = self.demo_mode.strip().lower()
        if mode == "true":
            return True
        if mode == "false":
            return False
        # "auto": activate Demo Mode only when no provider key is present
        return not self.has_configured_api_key


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
