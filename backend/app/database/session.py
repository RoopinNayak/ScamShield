"""SQLAlchemy engine, declarative base, and session dependency."""

from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Declarative base for ScamShield ORM models."""


def _resolve_database_url(raw_url: str) -> str:
    if raw_url.startswith("sqlite:///./"):
        backend_dir = Path(__file__).resolve().parents[2]
        rel_path = raw_url.removeprefix("sqlite:///./")
        return f"sqlite:///{backend_dir / rel_path}"
    return raw_url


settings = get_settings()
resolved_db_url = _resolve_database_url(settings.database_url)
connect_args = {"check_same_thread": False} if resolved_db_url.startswith("sqlite") else {}

engine = create_engine(
    resolved_db_url,
    connect_args=connect_args,
    future=True,
)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)


def init_db() -> None:
    """Create database tables if they do not yet exist."""
    from app.models import analysis  # noqa: F401

    Base.metadata.create_all(bind=engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a transactional SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
