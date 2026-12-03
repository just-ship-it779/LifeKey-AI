"""
Document extraction layer.

Hierarchy:
  1. If the file is a PDF  →  try PyMuPDF text extraction first.
  2. If PyMuPDF yields < MIN_CHARS (scanned / image-only PDF)  →  render pages
     to images and run pytesseract OCR.
  3. If the file is JPEG/PNG  →  run pytesseract OCR directly.

Returns:
  - full_text: concatenated text from all pages
  - page_images: PIL Image objects (one per page, or the original image)
  - ocr_used: bool
  - page_count: int

All page_images are kept in memory for passing to Gemini's multimodal API
(which accepts PIL images directly).  Images are downscaled to stay under
Gemini's 4 MB per-part limit.
"""
from __future__ import annotations

import io
import logging
from dataclasses import dataclass, field
from pathlib import Path

from PIL import Image

logger = logging.getLogger(__name__)

MIN_CHARS_FOR_NATIVE_PDF = 80  # fewer than this → treat as scanned
MAX_IMAGE_PIXELS = 2048        # longest edge — keep cost + latency down
GEMINI_MAX_BYTES_PER_IMAGE = 3_900_000  # ~3.9 MB safety margin


@dataclass
class ExtractionOutput:
    full_text: str
    page_images: list[Image.Image] = field(default_factory=list)
    ocr_used: bool = False
    page_count: int = 0
    errors: list[str] = field(default_factory=list)


def _resize_image(img: Image.Image) -> Image.Image:
    """Downscale image so its longest edge <= MAX_IMAGE_PIXELS."""
    w, h = img.size
    longest = max(w, h)
    if longest <= MAX_IMAGE_PIXELS:
        return img
    scale = MAX_IMAGE_PIXELS / longest
    new_size = (int(w * scale), int(h * scale))
    return img.resize(new_size, Image.LANCZOS)


def _image_bytes(img: Image.Image) -> int:
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.tell()


def _ocr_image(img: Image.Image, tesseract_cmd: str = "") -> str:
    """Run pytesseract on a single image. Returns empty string on failure."""
    try:
        import pytesseract
        if tesseract_cmd:
            pytesseract.pytesseract.tesseract_cmd = tesseract_cmd
        return pytesseract.image_to_string(img, lang="eng")
    except Exception as exc:
        logger.warning("OCR failed: %s", exc)
        return ""


def extract_from_pdf(
    file_bytes: bytes,
    tesseract_cmd: str = "",
) -> ExtractionOutput:
    """Extract text (and images for Gemini) from a PDF file."""
    try:
        import fitz  # PyMuPDF
    except ImportError:
        return ExtractionOutput(
            full_text="",
            errors=["PyMuPDF not installed — install with: pip install PyMuPDF"],
        )

    result = ExtractionOutput(full_text="")

    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        result.page_count = len(doc)

        # ── Pass 1: native text extraction ──────────────────────────────────
        native_pages: list[str] = []
        page_pil_images: list[Image.Image] = []

        for page in doc:
            native_pages.append(page.get_text("text"))

            # Render page to image for Gemini (always, so it can read tables,
            # charts, stamps that are not in the text layer)
            mat = fitz.Matrix(2.0, 2.0)   # 2× zoom → 144 DPI
            pix = page.get_pixmap(matrix=mat)
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            img = _resize_image(img)
            # Only keep if under byte limit
            if _image_bytes(img) < GEMINI_MAX_BYTES_PER_IMAGE:
                page_pil_images.append(img)

        native_text = "\n\n".join(native_pages).strip()
        result.page_images = page_pil_images

        # ── Pass 2: OCR if native text is too short ─────────────────────────
        if len(native_text) < MIN_CHARS_FOR_NATIVE_PDF:
            logger.info("Native PDF text too short (%d chars) — switching to OCR", len(native_text))
            ocr_pages: list[str] = []
            for img in page_pil_images:
                ocr_pages.append(_ocr_image(img, tesseract_cmd))
            result.full_text = "\n\n".join(ocr_pages).strip()
            result.ocr_used = True
        else:
            result.full_text = native_text

        doc.close()

    except Exception as exc:
        logger.exception("PDF extraction failed")
        result.errors.append(f"PDF extraction error: {exc}")

    return result


def extract_from_image(
    file_bytes: bytes,
    tesseract_cmd: str = "",
) -> ExtractionOutput:
    """Extract text from a JPEG or PNG image using OCR."""
    result = ExtractionOutput(full_text="")
    try:
        img = Image.open(io.BytesIO(file_bytes)).convert("RGB")
        img = _resize_image(img)
        result.page_images = [img]
        result.page_count = 1
        result.full_text = _ocr_image(img, tesseract_cmd)
        result.ocr_used = True
    except Exception as exc:
        logger.exception("Image extraction failed")
        result.errors.append(f"Image extraction error: {exc}")
    return result


def extract(
    file_bytes: bytes,
    file_name: str,
    tesseract_cmd: str = "",
) -> ExtractionOutput:
    """Main entry point. Routes to PDF or image extractor based on file name."""
    ext = Path(file_name).suffix.lower()
    if ext == ".pdf":
        return extract_from_pdf(file_bytes, tesseract_cmd)
    elif ext in {".jpg", ".jpeg", ".png"}:
        return extract_from_image(file_bytes, tesseract_cmd)
    else:
        return ExtractionOutput(
            full_text="",
            errors=[f"Unsupported file type: {ext}. Accepted: .pdf, .jpg, .jpeg, .png"],
        )
