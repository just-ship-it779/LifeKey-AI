"""
Generates synthetic medical test reports as PDF files and PNG images.

These are used for end-to-end testing of the LifeKey AI document processing
pipeline WITHOUT needing to upload real patient data.

Usage:
    python generate_test_reports.py

Outputs in tests/fixtures/:
    blood_report.pdf          — comprehensive CBC + metabolic panel
    prescription.pdf          — multi-medication prescription
    discharge_summary.pdf     — hospital discharge note
    scanned_blood_report.png  — simulates a scanned document (for OCR testing)

Requires: pip install reportlab Pillow
"""
from __future__ import annotations

import os
from pathlib import Path

OUTPUT_DIR = Path(__file__).parent / "fixtures"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


# ─── Helper ───────────────────────────────────────────────────────────────────

def _ensure_reportlab():
    try:
        from reportlab.lib.pagesizes import A4
        return True
    except ImportError:
        print("reportlab not installed — run: pip install reportlab")
        return False


# ─── Blood Report ─────────────────────────────────────────────────────────────

BLOOD_REPORT_TEXT = """
APOLLO DIAGNOSTICS — LABORATORY REPORT
Patient Name: Arjun Sharma                     Lab No: APD-2024-11856
Age/Sex: 36 Years / Male                       Ref. By: Dr. R. Nair
Date Collected: 15-Nov-2024                    Date Reported: 15-Nov-2024
======================================================================

COMPLETE BLOOD COUNT (CBC)
Test                    Result      Unit        Reference Range     Remark
Haemoglobin             13.8        g/dL        13.0 – 17.0         Normal
Total WBC Count         7,200       cells/cu mm 4,000 – 11,000      Normal
Neutrophils             62          %           40 – 75             Normal
Lymphocytes             28          %           20 – 45             Normal
Platelet Count          2,10,000    cells/cu mm 1,50,000–4,50,000   Normal
MCV                     86.4        fL          83.0 – 101.0        Normal
MCH                     28.2        pg          27.0 – 32.0         Normal
MCHC                    32.6        g/dL        31.5 – 34.5         Normal

DIABETES PANEL
Test                    Result      Unit        Reference Range     Remark
Fasting Blood Glucose   142         mg/dL       70 – 100            HIGH *
HbA1c                   7.2         %           < 7.0 (Target)      HIGH *
Fasting Insulin         14.2        µIU/mL      2.0 – 25.0          Normal

LIPID PROFILE
Test                    Result      Unit        Reference Range     Remark
Total Cholesterol       198         mg/dL       < 200               Normal
HDL Cholesterol         48          mg/dL       > 40 (Men)          Normal
LDL Cholesterol         128         mg/dL       < 100 (Optimal)     HIGH *
Triglycerides           110         mg/dL       < 150               Normal
VLDL Cholesterol        22          mg/dL       < 30                Normal
TC/HDL Ratio            4.1                     < 4.5               Normal

LIVER FUNCTION TEST
Test                    Result      Unit        Reference Range     Remark
Total Bilirubin         0.8         mg/dL       0.2 – 1.2           Normal
SGPT (ALT)              28          U/L         7 – 56              Normal
SGOT (AST)              24          U/L         10 – 40             Normal
Alkaline Phosphatase    78          U/L         44 – 147            Normal
Total Protein           7.2         g/dL        6.4 – 8.3           Normal
Albumin                 4.0         g/dL        3.5 – 5.0           Normal

KIDNEY FUNCTION TEST
Test                    Result      Unit        Reference Range     Remark
Serum Creatinine        1.0         mg/dL       0.7 – 1.3           Normal
Blood Urea Nitrogen     16          mg/dL       7 – 25              Normal
eGFR                    82          mL/min/1.73m² > 60              Normal
Uric Acid               5.8         mg/dL       3.4 – 7.0           Normal
Sodium (Na)             139         mEq/L       136 – 145           Normal
Potassium (K)           4.1         mEq/L       3.5 – 5.0           Normal

NOTE: * Values outside reference range. Please consult your physician.
      This report is for the specific patient only and should not be
      shared without medical supervision.

Authorised by: Dr. P. Mehta, MD (Pathology)
Apollo Diagnostics, Andheri West, Mumbai — Tel: +91-22-26200000
""".strip()


PRESCRIPTION_TEXT = """
APOLLO HOSPITALS
Department of Internal Medicine
Dr. R. Nair — MBBS, MD (Internal Medicine), DNB
Reg. No: MCI/2345/2015
Date: 15-Nov-2024
======================================================================

Patient: Arjun Sharma          Age: 36Y/M        OPD No: AP-24-9821

Diagnosis: Type 2 Diabetes Mellitus (E11), Dyslipidaemia (E78.5)

Rx:
1. Tab. METFORMIN 500 mg
   Take: 1 tablet twice daily with meals (morning and night)
   Qty: 60 tablets (1 month supply)

2. Tab. ATORVASTATIN 10 mg
   Take: 1 tablet once daily at bedtime
   Qty: 30 tablets

3. Cap. VITAMIN D3 60,000 IU (Cholecalciferol)
   Take: 1 capsule once weekly
   Qty: 4 capsules

Advice:
  - Follow diabetic diet (low glycaemic index foods)
  - 30 minutes brisk walking daily
  - Avoid refined carbohydrates and sweetened beverages
  - Monitor fasting blood glucose weekly at home
  - Recheck HbA1c, lipid profile after 3 months

Follow up: After 3 months or earlier if any concerns

Signature: Dr. R. Nair
Apollo Hospitals, Navi Mumbai
Contact: +91-22-27660000
""".strip()


DISCHARGE_SUMMARY_TEXT = """
HINDUJA HOSPITAL & MEDICAL RESEARCH CENTRE
DISCHARGE SUMMARY
======================================================================
Patient Name  : Arjun Sharma            MRD No   : HH-2023-44821
Age/Sex       : 35 Years / Male          Ward     : General Medicine, Bed 14
Admission Date: 02-Oct-2023 (10:30 hrs) Discharge: 05-Oct-2023 (12:00 hrs)
Consultant    : Dr. S. Mehta, MD (Medicine)

CHIEF COMPLAINT:
Productive cough with fever for 5 days. Shortness of breath on exertion.

DIAGNOSIS AT DISCHARGE:
Primary   : Community-Acquired Pneumonia (Right lower lobe) — J18.1
Secondary : Known Type 2 Diabetes Mellitus (on Metformin)

INVESTIGATIONS DURING ADMISSION:
  - Chest X-Ray (02-Oct-2023): Right lower lobe consolidation, no pleural effusion
  - CBC: WBC 13,400 cells/cu mm (elevated), Neutrophils 78%
  - CRP: 42 mg/L (elevated, reference < 5)
  - Blood cultures: No growth (3-day report)
  - Blood Glucose on admission: 188 mg/dL (elevated)
  - SpO2 on admission: 92% on room air → improved to 98% by Day 2

TREATMENT GIVEN:
  - Inj. Amoxicillin-Clavulanate 1.2g IV every 8 hours for 3 days
  - Tab. Azithromycin 500mg OD for 5 days
  - Nebulisation with Salbutamol + Ipratropium 4 hourly for 2 days
  - IV Fluid: Normal Saline 500 mL
  - Insulin sliding scale for 3 days (glucose controlled by Day 3)

CONDITION AT DISCHARGE: Improved — Afebrile, SpO2 98% on room air

DISCHARGE MEDICATIONS:
  1. Tab. Amoxicillin-Clavulanate 625 mg twice daily × 5 days
  2. Tab. Azithromycin 500 mg once daily × 2 more days
  3. Resume Tab. Metformin 500 mg twice daily (held during admission)

FOLLOW-UP:
  - Repeat Chest X-Ray after 6 weeks
  - Follow up with Dr. Mehta after 2 weeks
  - Continue diabetes medications and regular monitoring

Emergency Contact: Priya Sharma (Spouse) — +91-98765-11111

Signed: Dr. S. Mehta          Dr. A. Joshi (Resident)
Hinduja Hospital, Mahim, Mumbai
""".strip()


# ─── PDF generation ───────────────────────────────────────────────────────────

def _make_pdf(text: str, output_path: Path) -> None:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import cm
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, HRFlowable
    from reportlab.lib.enums import TA_LEFT
    from reportlab.lib import colors

    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=A4,
        rightMargin=2*cm, leftMargin=2*cm,
        topMargin=2*cm, bottomMargin=2*cm,
    )
    styles = getSampleStyleSheet()
    mono_style = ParagraphStyle(
        "Mono",
        parent=styles["Normal"],
        fontName="Courier",
        fontSize=8.5,
        leading=12,
        textColor=colors.black,
    )

    story = []
    for line in text.split("\n"):
        escaped = (
            line
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
        )
        story.append(Paragraph(escaped if escaped.strip() else "&nbsp;", mono_style))

    doc.build(story)
    print(f"  Created: {output_path}")


# ─── PNG generation (simulates scanned document) ─────────────────────────────

def _make_scanned_png(text: str, output_path: Path) -> None:
    """
    Renders text onto a white image with slight rotation and noise to simulate
    a scanned document — useful for testing the OCR fallback path.
    """
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    import random

    W, H = 794, 1123   # A4 at 96 DPI
    img = Image.new("RGB", (W, H), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)

    # Try to use a monospace font; fall back to default
    try:
        font = ImageFont.truetype("cour.ttf", 11)
    except (IOError, OSError):
        font = ImageFont.load_default()

    x, y = 40, 40
    line_height = 14
    for line in text.split("\n"):
        draw.text((x, y), line, fill=(10, 10, 10), font=font)
        y += line_height
        if y > H - 40:
            break

    # Add mild scan noise
    img = img.filter(ImageFilter.GaussianBlur(0.4))
    # Slight brightness variation
    from PIL import ImageEnhance
    img = ImageEnhance.Brightness(img).enhance(0.97)

    img.save(str(output_path), "PNG", dpi=(96, 96))
    print(f"  Created: {output_path}")


# ─── Main ─────────────────────────────────────────────────────────────────────

def main():
    if not _ensure_reportlab():
        return

    print("Generating synthetic test reports…")
    print(f"Output directory: {OUTPUT_DIR}")

    _make_pdf(BLOOD_REPORT_TEXT,    OUTPUT_DIR / "blood_report.pdf")
    _make_pdf(PRESCRIPTION_TEXT,    OUTPUT_DIR / "prescription.pdf")
    _make_pdf(DISCHARGE_SUMMARY_TEXT, OUTPUT_DIR / "discharge_summary.pdf")

    # Scanned PNG — uses only part of the blood report for brevity
    _make_scanned_png(
        BLOOD_REPORT_TEXT[:1200],
        OUTPUT_DIR / "scanned_blood_report.png",
    )

    print("\nAll test files generated successfully.")
    print("Use these with the test_pipeline.py script or upload them in the UI.")


if __name__ == "__main__":
    main()
