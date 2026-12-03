"""Document text extraction (PDF native text, routing, image resizing)."""
from __future__ import annotations

import fitz  # PyMuPDF
from PIL import Image

import extraction

REPORT_TEXT = "COMPLETE BLOOD COUNT\nHaemoglobin 13.8 g/dL (13.0 - 17.0) Normal\nPlatelet Count 210000 per cu mm Normal"


def make_pdf(text: str, pages: int = 1) -> bytes:
    doc = fitz.open()
    for _ in range(pages):
        doc.new_page().insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def test_pdf_with_text_layer_uses_native_text_not_ocr():
    out = extraction.extract(make_pdf(REPORT_TEXT, pages=2), "report.pdf")
    assert "Haemoglobin 13.8" in out.full_text
    assert out.ocr_used is False
    assert out.page_count == 2
    assert len(out.page_images) == 2  # rendered pages are kept for Gemini
    assert out.errors == []


def test_pdf_with_too_little_text_falls_back_to_ocr(monkeypatch):
    monkeypatch.setattr(extraction, "_ocr_image", lambda img, cmd="": "OCR TEXT")
    out = extraction.extract(make_pdf("x"), "scan.pdf")
    assert out.ocr_used is True
    assert out.full_text == "OCR TEXT"


def test_unsupported_extension_returns_error_instead_of_raising():
    out = extraction.extract(b"anything", "notes.docx")
    assert out.full_text == ""
    assert "Unsupported file type" in out.errors[0]


def test_corrupt_image_returns_error_instead_of_raising():
    out = extraction.extract(b"not an image", "photo.png")
    assert out.errors and out.full_text == ""


def test_large_images_are_downscaled_to_max_edge():
    img = extraction._resize_image(Image.new("RGB", (4096, 1024)))
    assert img.size == (extraction.MAX_IMAGE_PIXELS, extraction.MAX_IMAGE_PIXELS // 4)
    small = Image.new("RGB", (800, 600))
    assert extraction._resize_image(small) is small
