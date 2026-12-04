"""Screenshot validation and OCR/Vision text extraction service."""

from io import BytesIO
from pathlib import Path
import shutil
import subprocess
import tempfile

from PIL import Image, UnidentifiedImageError

from app.core.config import Settings
from app.core.constants import ALLOWED_IMAGE_EXTENSIONS, ALLOWED_IMAGE_MIME_TYPES
from app.schemas.analysis import ImageExtractionResponse
from app.services.demo_analyzer import detect_script_language
from app.services.llm_provider import LLMProvider, LLMProviderError, build_live_provider


class ImageValidationError(Exception):
    """Raised when an uploaded file fails format, size, or readability validation."""


def _detect_magic_mime(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def validate_uploaded_image(
    filename: str,
    content_type: str | None,
    raw_bytes: bytes,
    max_bytes: int,
) -> tuple[str, int, int, dict[str, str]]:
    """Validate file extension, MIME header, magic bytes, size limit, and Pillow readability."""
    if not raw_bytes:
        raise ImageValidationError("Uploaded image file is empty.")

    if len(raw_bytes) > max_bytes:
        max_mb = max_bytes // (1024 * 1024)
        raise ImageValidationError(f"Image exceeds maximum allowed size of {max_mb} MB.")

    ext = Path(filename or "upload.png").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise ImageValidationError(
            "Unsupported file extension. Only JPG, JPEG, PNG, and WEBP screenshots are allowed."
        )

    if content_type and content_type.lower() not in ALLOWED_IMAGE_MIME_TYPES:
        raise ImageValidationError(
            f"Unsupported MIME type '{content_type}'. Allowed types: image/jpeg, image/png, image/webp."
        )

    magic_mime = _detect_magic_mime(raw_bytes)
    if magic_mime is None:
        raise ImageValidationError(
            "Invalid or corrupted image header. File does not match JPEG, PNG, or WEBP signatures."
        )

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(BytesIO(raw_bytes)) as img:
            width, height = img.size
            info = {str(k): str(v) for k, v in img.info.items() if isinstance(v, (str, bytes))}
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ImageValidationError(f"Unreadable or corrupted image file: {exc}") from exc

    if width < 16 or height < 16:
        raise ImageValidationError("Image dimensions are too small to contain readable text.")

    return magic_mime, width, height, info


def _try_local_tesseract(raw_bytes: bytes, ext: str) -> str | None:
    tesseract_bin = shutil.which("tesseract")
    if not tesseract_bin:
        return None
    with tempfile.NamedTemporaryFile(suffix=ext, delete=True) as tmp:
        tmp.write(raw_bytes)
        tmp.flush()
        proc = subprocess.run(
            [tesseract_bin, tmp.name, "stdout", "--psm", "6"],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            return proc.stdout.strip()
    return None


_ISO_LANG_MAP = {
    "en": "English",
    "hi": "Hindi",
    "ta": "Tamil",
    "te": "Telugu",
    "kn": "Kannada",
    "ml": "Malayalam",
    "bn": "Bengali",
    "mr": "Marathi",
}


async def extract_screenshot_text(
    filename: str,
    content_type: str | None,
    raw_bytes: bytes,
    settings: Settings,
    provider: LLMProvider | None = None,
) -> ImageExtractionResponse:
    """Validate screenshot and extract untrusted message text via Vision LLM or Demo/OCR fallback."""
    mime_type, width, height, img_info = validate_uploaded_image(
        filename=filename,
        content_type=content_type,
        raw_bytes=raw_bytes,
        max_bytes=settings.max_image_bytes,
    )

    warnings: list[str] = [
        "Extracted screenshot text is treated strictly as untrusted data and sanitized before classification."
    ]
    ext = Path(filename or "upload.png").suffix.lower()

    if not settings.is_demo_mode:
        live_provider = provider or build_live_provider(settings)
        ocr_payload = await live_provider.extract_text_from_image(raw_bytes, mime_type)
        extracted_text = str(ocr_payload.get("extracted_text", "")).strip()
        if not extracted_text:
            raise ImageValidationError(
                "No readable message text could be extracted from this screenshot. Please crop closer to the message and retry."
            )
        raw_lang = str(ocr_payload.get("detected_language") or "").strip()
        detected_language = _ISO_LANG_MAP.get(
            raw_lang.lower(),
            raw_lang if raw_lang else detect_script_language(extracted_text, "Auto Detect"),
        )
        return ImageExtractionResponse(
            filename=filename,
            mime_type=mime_type,
            size_bytes=len(raw_bytes),
            width=width,
            height=height,
            extracted_text=extracted_text,
            detected_language=detected_language,
            is_demo_mode=False,
            extraction_method=f"{live_provider.provider_name}_vision",
            warnings=warnings,
        )

    # Demo mode: try local tesseract if installed, else check PNG embedded sample text metadata
    tesseract_text = _try_local_tesseract(raw_bytes, ext)
    if tesseract_text:
        return ImageExtractionResponse(
            filename=filename,
            mime_type=mime_type,
            size_bytes=len(raw_bytes),
            width=width,
            height=height,
            extracted_text=tesseract_text,
            detected_language=detect_script_language(tesseract_text, "Auto Detect"),
            is_demo_mode=True,
            extraction_method="local_tesseract_ocr",
            warnings=warnings,
        )

    embedded_demo_text = img_info.get("scamshield_demo_text", "").strip()
    if embedded_demo_text:
        return ImageExtractionResponse(
            filename=filename,
            mime_type=mime_type,
            size_bytes=len(raw_bytes),
            width=width,
            height=height,
            extracted_text=embedded_demo_text,
            detected_language=detect_script_language(embedded_demo_text, "Auto Detect"),
            is_demo_mode=True,
            extraction_method="demo_sample_metadata",
            warnings=[
                *warnings,
                "DEMO MODE: Loaded embedded text from ScamShield sample screenshot. Configure GEMINI_API_KEY for live Vision OCR on arbitrary screenshots.",
            ],
        )

    raise LLMProviderError(
        "DEMO MODE: Image passed validation, but automatic Vision OCR requires GEMINI_API_KEY (or local tesseract). "
        "Please configure an API key in .env, install tesseract, or test with one of the built-in sample screenshots."
    )
