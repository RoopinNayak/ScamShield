"""FastAPI application entrypoint for ScamShield."""

from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.core.config import get_settings
from app.core.logging_config import configure_logging
from app.database.session import init_db

settings = get_settings()
configure_logging(settings.log_level)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    logger.info(
        "ScamShield backend initialized | provider=%s | demo_mode=%s",
        settings.llm_provider,
        settings.is_demo_mode,
    )
    yield


app = FastAPI(
    title="ScamShield API",
    version=settings.app_version,
    description=(
        "Explainable Multilingual Scam Message Detection Using Prompt Engineering. "
        "Implements a 4-stage methodology (Sanitise & Wrap, Feature Extraction, "
        "3-Run Self-Consistency Classification, and Multilingual Explanation) with "
        "5-layer prompt injection defense."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(api_router)
