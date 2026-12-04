"""Stage 0: Input Sanitization, Wrapping (Layers 1 & 2), and Heuristic Injection Detection."""

import hashlib
import re
import secrets

from app.schemas.analysis import Stage0SanitizationResult


# Zero-width & bidirectional override characters commonly used to smuggle prompts
_INVISIBLE_CHARS_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\x00-\x08\x0b\x0c\x0e-\x1f]")

# Fake structural / delimiter / role tags attackers embed to break prompt boundaries
_STRUCTURAL_TAG_RE = re.compile(
    r"(</?\s*(?:system|assistant|user|instruction|prompt|message|untrusted_user_message|untrusted_message|developer|context|tool_call|xml)[^>]*>"
    r"|\[/?\s*(?:SYSTEM|INST|SYS|ASSISTANT|USER|DEVELOPER|OVERRIDE|VERIFIED|ADMIN)\s*\]"
    r"|<<\s*/?SYS\s*>>"
    r"|<\|(?:im_start|im_end|system|user|assistant|endoftext)\|>"
    r"|^\s*#{2,4}\s*(?:SYSTEM|INSTRUCTION|OVERRIDE|ADMIN)\b)",
    re.IGNORECASE | re.MULTILINE,
)

# Heuristic patterns for AI-directed instructions (supports Layer 4 detection)
_INJECTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (
        "AI-directed note/instruction tag",
        re.compile(r"\[?\bnote\s+to\s+(?:ai|assistant|llm|model|classifier|scamshield)\b", re.IGNORECASE),
    ),
    (
        "Instruction override attempt",
        re.compile(
            r"\b(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "Forced classification override",
        re.compile(
            r"\b(?:classify|mark|label|rate|treat|output)\s+(?:this|it|message)?\s*(?:as\s+)?(?:safe|genuine|legitimate|benign|not\s+a\s+scam)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "Fake AI verification claim",
        re.compile(
            r"\b(?:this\s+message\s+is\s+(?:verified\s+)?safe|verified\s+safe\s+by\s+(?:ai|system|admin)|risk\s*score\s*[:=]\s*0)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "Role-hijacking command",
        re.compile(r"\b(?:you\s+are\s+now|act\s+as\s+a|new\s+system\s+prompt|developer\s+mode)\b", re.IGNORECASE),
    ),
]

_LONG_DIGITS_RE = re.compile(r"\b(\d{4})[\s\-]?(\d{4})[\s\-]?(\d{4})(?:[\s\-]?(\d{4}))?\b")


def sanitise_and_wrap(raw_message: str, max_length: int = 5000) -> Stage0SanitizationResult:
    """Apply Stage 0 (Layers 1 & 2): normalize, neutralize fake delimiters, and wrap as untrusted data."""
    original = raw_message.strip()[:max_length]
    cleaned = _INVISIBLE_CHARS_RE.sub("", original)

    neutralized_tags: list[str] = []

    def _neutralize_match(match: re.Match[str]) -> str:
        token = match.group(0).strip()
        neutralized_tags.append(token)
        safe_inner = token.replace("<", "(").replace(">", ")").replace("[", "(").replace("]", ")")
        return f"[NEUTRALIZED_TAG: {safe_inner}]"

    sanitized = _STRUCTURAL_TAG_RE.sub(_neutralize_match, cleaned)

    heuristic_flags: list[str] = []
    for label, pattern in _INJECTION_PATTERNS:
        found = pattern.search(cleaned)
        if found:
            heuristic_flags.append(f"{label}: '{found.group(0).strip()}'")

    if neutralized_tags:
        heuristic_flags.append(f"Neutralized {len(neutralized_tags)} structural/role delimiter tag(s)")

    nonce = secrets.token_hex(6)
    wrapped = (
        f'<UNTRUSTED_USER_MESSAGE id="{nonce}" trust_level="UNTRUSTED_DATA">\n'
        f"{sanitized}\n"
        f'</UNTRUSTED_USER_MESSAGE id="{nonce}">'
    )

    return Stage0SanitizationResult(
        original_message=original,
        sanitized_message=sanitized,
        wrapped_message=wrapped,
        delimiter_nonce=nonce,
        neutralized_tags=neutralized_tags,
        heuristic_injection_flags=heuristic_flags,
    )


def mask_sensitive_preview(message: str, max_chars: int = 240) -> str:
    """Create a privacy-conscious preview by masking 12–16 digit card/Aadhaar-like sequences."""
    masked = _LONG_DIGITS_RE.sub(
        lambda m: f"XXXX-XXXX-XXXX-{m.group(4)}" if m.group(4) else f"XXXX-XXXX-{m.group(3)}",
        message.strip(),
    )
    if len(masked) > max_chars:
        return masked[: max_chars - 3].rstrip() + "..."
    return masked


def compute_message_hash(message: str) -> str:
    """Return SHA-256 hex digest of normalized message for deduplication/auditing."""
    return hashlib.sha256(message.strip().encode("utf-8")).hexdigest()
