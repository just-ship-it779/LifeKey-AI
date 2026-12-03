"""
End-to-end test for the LifeKey AI document processing pipeline.

Tests:
  1. Text extraction from each synthetic PDF.
  2. OCR extraction from the scanned PNG.
  3. Gemini extraction (if GEMINI_API_KEY is set).
  4. Full HTTP pipeline via the FastAPI /api/process endpoint.

Usage:
    # From the backend/ directory:
    python tests/test_pipeline.py

    # Test only extraction (no Gemini, no server needed):
    python tests/test_pipeline.py --extraction-only

    # Test against a running server:
    python tests/test_pipeline.py --server http://localhost:8000
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

# Allow importing backend modules when run from tests/ or backend/
sys.path.insert(0, str(Path(__file__).parent.parent))

FIXTURES_DIR = Path(__file__).parent / "fixtures"
RESULTS_DIR  = Path(__file__).parent / "results"
RESULTS_DIR.mkdir(exist_ok=True)


# ─── Colour output helpers ────────────────────────────────────────────────────
def _ok(msg: str)   -> None: print(f"  ✅  {msg}")
def _warn(msg: str) -> None: print(f"  ⚠️   {msg}")
def _fail(msg: str) -> None: print(f"  ❌  {msg}")
def _info(msg: str) -> None: print(f"  ℹ️   {msg}")
def _head(msg: str) -> None: print(f"\n{'─'*60}\n{msg}\n{'─'*60}")


# ─── Test: text extraction ────────────────────────────────────────────────────

def test_extraction() -> bool:
    _head("TEST 1 — Text extraction (PyMuPDF + OCR)")
    from extraction import extract

    test_cases = [
        ("blood_report.pdf",          "pdf",   False, 200),
        ("prescription.pdf",          "pdf",   False, 100),
        ("discharge_summary.pdf",     "pdf",   False, 200),
        ("scanned_blood_report.png",  "image", True,   30),   # OCR — fewer chars expected
    ]

    all_passed = True
    for file_name, file_type, expect_ocr, min_chars in test_cases:
        path = FIXTURES_DIR / file_name
        if not path.exists():
            _warn(f"Fixture not found: {path} — run generate_test_reports.py first")
            continue

        t0 = time.time()
        with open(path, "rb") as f:
            file_bytes = f.read()

        result = extract(file_bytes, file_name)
        elapsed = time.time() - t0

        if result.errors:
            _fail(f"{file_name}: {result.errors}")
            all_passed = False
            continue

        chars = len(result.full_text)
        pages = result.page_count
        ocr   = result.ocr_used

        if chars < min_chars:
            _fail(f"{file_name}: only {chars} chars extracted (expected ≥ {min_chars})")
            all_passed = False
        elif expect_ocr and not ocr:
            _warn(f"{file_name}: expected OCR to be used but it wasn't")
        else:
            _ok(
                f"{file_name}: {chars} chars, {pages} page(s), "
                f"ocr={ocr}, images={len(result.page_images)}, {elapsed:.2f}s"
            )

    return all_passed


# ─── Test: Gemini extraction ──────────────────────────────────────────────────

def test_gemini() -> bool:
    _head("TEST 2 — Gemini extraction")

    api_key = os.getenv("GEMINI_API_KEY", "")
    if not api_key:
        _warn("GEMINI_API_KEY not set — skipping Gemini tests")
        return True

    from extraction import extract
    from gemini_extractor import analyse_document

    path = FIXTURES_DIR / "blood_report.pdf"
    if not path.exists():
        _warn("blood_report.pdf fixture not found — run generate_test_reports.py")
        return True

    with open(path, "rb") as f:
        file_bytes = f.read()

    _info("Extracting text from blood_report.pdf…")
    ext = extract(file_bytes, "blood_report.pdf")

    _info(f"Calling Gemini {os.getenv('GEMINI_MODEL', 'gemini-1.5-flash')}…")
    t0 = time.time()
    result, steps = analyse_document(
        extracted_text=ext.full_text,
        page_images=ext.page_images,
        file_name="blood_report.pdf",
        hint_doc_type="blood_report",
        gemini_api_key=api_key,
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-1.5-flash"),
        ocr_used=ext.ocr_used,
    )
    elapsed = time.time() - t0

    for step in steps:
        _info(step)

    all_passed = True
    if result.overall_confidence < 0.1:
        _fail(f"Overall confidence too low: {result.overall_confidence}")
        all_passed = False
    else:
        _ok(f"Document type: {result.document_type.value}")
        _ok(f"Date: {result.document_date}")
        _ok(f"Hospital: {result.hospital}")
        _ok(f"Doctor: {result.doctor}")
        _ok(f"Extracted {len(result.extracted_values)} values in {elapsed:.2f}s")
        _ok(f"Confidence: {result.overall_confidence:.0%}")

    # Verify key expected values are present
    value_names = {v.name.lower() for v in result.extracted_values}
    expected_markers = ["hba1c", "fasting", "ldl", "haemoglobin", "cholesterol"]
    found = [m for m in expected_markers if any(m in n for n in value_names)]
    if len(found) < 3:
        _warn(f"Expected several key markers — only found: {found}")
    else:
        _ok(f"Key markers found: {found}")

    # Save result for inspection
    out_path = RESULTS_DIR / "blood_report_extraction.json"
    with open(out_path, "w") as f:
        json.dump(result.model_dump(), f, indent=2, default=str)
    _info(f"Full extraction saved to: {out_path}")

    return all_passed


# ─── Test: HTTP pipeline ──────────────────────────────────────────────────────

def test_http_pipeline(server_url: str) -> bool:
    _head(f"TEST 3 — Full HTTP pipeline → {server_url}")

    try:
        import httpx
    except ImportError:
        _warn("httpx not installed — skipping HTTP pipeline test")
        return True

    all_passed = True

    # Health check
    try:
        resp = httpx.get(f"{server_url}/api/health", timeout=5)
        resp.raise_for_status()
        health = resp.json()
        _ok(f"Health check: {health}")
        if not health.get("gemini_configured"):
            _warn("Gemini not configured on server — extraction will return stub")
    except Exception as exc:
        _fail(f"Health check failed: {exc}")
        return False

    # Upload test
    path = FIXTURES_DIR / "blood_report.pdf"
    if not path.exists():
        _warn("blood_report.pdf fixture not found — skipping upload test")
        return True

    with open(path, "rb") as f:
        file_bytes = f.read()

    _info("Uploading blood_report.pdf…")
    t0 = time.time()
    try:
        resp = httpx.post(
            f"{server_url}/api/process",
            files={"file": ("blood_report.pdf", file_bytes, "application/pdf")},
            data={"document_type_hint": "blood_report"},
            headers={"Authorization": "Bearer dev-token"},
            timeout=60,
        )
        resp.raise_for_status()
        result = resp.json()
        elapsed = time.time() - t0

        _ok(f"Process returned in {elapsed:.2f}s")
        _ok(f"Document ID: {result.get('document_id')}")
        extraction = result.get("extraction", {})
        _ok(f"Type: {extraction.get('document_type')}")
        _ok(f"Values: {len(extraction.get('extracted_values', []))}")
        _ok(f"Confidence: {extraction.get('overall_confidence', 0):.0%}")

        for step in result.get("processing_steps", []):
            _info(f"  {step}")

        # Save HTTP result
        out_path = RESULTS_DIR / "http_response.json"
        with open(out_path, "w") as f:
            json.dump(result, f, indent=2, default=str)
        _info(f"Full HTTP response saved to: {out_path}")

    except Exception as exc:
        _fail(f"Upload failed: {exc}")
        all_passed = False

    return all_passed


# ─── Main ─────────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="LifeKey AI pipeline tests")
    parser.add_argument("--extraction-only", action="store_true")
    parser.add_argument("--server", default="", help="Server URL, e.g. http://localhost:8000")
    args = parser.parse_args()

    results: list[tuple[str, bool]] = []

    # Always run extraction test
    results.append(("Text extraction", test_extraction()))

    if not args.extraction_only:
        results.append(("Gemini extraction", test_gemini()))

    if args.server:
        results.append(("HTTP pipeline", test_http_pipeline(args.server)))

    # Summary
    _head("TEST SUMMARY")
    all_ok = True
    for name, passed in results:
        if passed:
            _ok(name)
        else:
            _fail(name)
            all_ok = False

    sys.exit(0 if all_ok else 1)


if __name__ == "__main__":
    main()
