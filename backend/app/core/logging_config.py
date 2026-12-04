"""Structured logging setup that never logs API secrets."""

import logging
import re
import sys


_SECRET_PATTERN = re.compile(
    r"(AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z\-_]{16,}|Bearer\s+[0-9A-Za-z\.\-_]+)",
    re.IGNORECASE,
)


class SecretRedactingFilter(logging.Filter):
    """Redact potential API keys or bearer tokens from log records."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = _SECRET_PATTERN.sub("[REDACTED_SECRET]", record.msg)
        if record.args:
            redacted_args = tuple(
                _SECRET_PATTERN.sub("[REDACTED_SECRET]", arg) if isinstance(arg, str) else arg
                for arg in (record.args if isinstance(record.args, tuple) else (record.args,))
            )
            record.args = redacted_args
        return True


def configure_logging(level: str = "INFO") -> None:
    """Configure root logger with consistent formatting and secret redaction."""
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(
        logging.Formatter("%(asctime)s | %(levelname)-8s | %(name)s | %(message)s")
    )
    handler.addFilter(SecretRedactingFilter())

    root = logging.getLogger()
    root.handlers.clear()
    root.setLevel(numeric_level)
    root.addHandler(handler)
