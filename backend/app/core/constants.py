"""Domain constants for ScamShield classification, risk scoring, and languages."""

from enum import Enum


class Verdict(str, Enum):
    SAFE = "SAFE"
    SUSPICIOUS = "SUSPICIOUS"
    LIKELY_SCAM = "LIKELY SCAM"
    SCAM = "SCAM"


SCAM_CATEGORIES: list[str] = [
    "UPI / Payment Scam",
    "KYC / Bank Account Scam",
    "Phishing / Fake Links",
    "Digital Arrest / Government Impersonation",
    "Job / Employment Scam",
    "Lottery / Prize Scam",
    "Courier / Delivery Scam",
    "OTP / Account Takeover Scam",
    "Investment / Financial Fraud",
    "Impersonation / Social Engineering",
    "Genuine / Legitimate Message",
]

GENUINE_CATEGORY = "Genuine / Legitimate Message"

SUPPORTED_LANGUAGES: list[str] = [
    "English",
    "Hindi",
    "Tamil",
    "Telugu",
    "Kannada",
    "Malayalam",
    "Bengali",
    "Marathi",
]

INPUT_LANGUAGE_OPTIONS: list[str] = ["Auto Detect", *SUPPORTED_LANGUAGES]

ALLOWED_IMAGE_MIME_TYPES: set[str] = {
    "image/jpeg",
    "image/png",
    "image/webp",
}

ALLOWED_IMAGE_EXTENSIONS: set[str] = {".jpg", ".jpeg", ".png", ".webp"}

RISK_SCORE_DISCLAIMER = (
    "This 0–100 risk score is an AI-generated risk estimate derived from prompt-engineered "
    "feature analysis and self-consistency voting, not a mathematically calibrated probability. "
    "ScamShield cannot guarantee detection of every scam; always verify suspicious messages "
    "through official bank, service, or government channels."
)

PRIVACY_NOTICE = (
    "Privacy Notice: Submitted messages are processed solely for scam analysis. Avoid submitting "
    "sensitive personal data (full Aadhaar/PAN numbers, passwords, or live banking PINs). History "
    "records store privacy-masked previews alongside analysis metadata in local SQLite storage, "
    "and API keys are never stored in the database or exposed to the browser."
)


def score_to_verdict(score: int | float) -> Verdict:
    """Map a 0–100 numerical risk score to the consistent four-tier verdict policy."""
    clamped = max(0, min(100, round(score)))
    if clamped <= 24:
        return Verdict.SAFE
    if clamped <= 49:
        return Verdict.SUSPICIOUS
    if clamped <= 79:
        return Verdict.LIKELY_SCAM
    return Verdict.SCAM
