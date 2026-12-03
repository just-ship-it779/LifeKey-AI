# LifeKey AI

**Your medical history, understood.** LifeKey AI turns scattered medical documents (lab reports, prescriptions, discharge summaries, scans) into one searchable, AI-organised personal health record.

[![CI](https://github.com/just-ship-it779/LifeKey-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/just-ship-it779/LifeKey-AI/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](LICENSE)
![React 19](https://img.shields.io/badge/React-19-20232a?logo=react)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi)
![Gemini](https://img.shields.io/badge/Google-Gemini-4285F4?logo=googlegemini)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ECF8E?logo=supabase)

**Live demo:** _link coming soon_ · click **Try Demo Account** on the login page, no sign-up needed.

> ⚠️ **Not medical advice.** LifeKey AI helps you organise and understand your own records. It does not diagnose conditions or recommend treatment. Always consult a qualified healthcare provider.

![LifeKey AI dashboard](docs/screenshots/dashboard.png)

## The problem

Most people's medical history is a pile of PDFs, phone photos and paper reports spread across hospitals and labs. When it matters (a new doctor, an emergency, tracking a condition over years) the information is hard to find and harder to understand.

LifeKey AI reads each document, extracts the values that matter, explains them in plain language, and keeps everything on one timeline you can search and ask questions about. **Nothing is saved until you review and approve what the AI extracted.**

## Features

| | |
| --- | --- |
| **Smart upload** | PDFs, scans and photos. Native PDF text is used when present; scanned pages fall back to OCR (Tesseract). |
| **AI extraction** | Gemini classifies the document and extracts test values, units, reference ranges, medications and dates, with a confidence score per value and a list of uncertain fields. |
| **Human approval** | You review and edit the extraction before it is saved as a verified record. |
| **Medical assistant** | Ask questions in plain English; answers come only from your own records and cite the source documents. |
| **Health timeline** | Every visit, test and prescription in chronological order. |
| **Doctor visit prep** | A structured summary of selected records to take to an appointment. |
| **Health Index** | An awareness score (0–100) by category, computed only from your verified records, with its confidence level. |
| **Emergency profile** | A QR code with only the fields you approve (blood group, allergies, medications). |

## Screenshots

| Upload and AI extraction | AI assistant |
| --- | --- |
| ![Upload](docs/screenshots/upload.png) | ![Assistant](docs/screenshots/assistant.png) |
| **Medical records** | **Health timeline** |
| ![Records](docs/screenshots/records.png) | ![Timeline](docs/screenshots/timeline.png) |
| **Doctor visit prep** | **Emergency profile** |
| ![Doctor visit](docs/screenshots/doctor-visit.png) | ![Emergency](docs/screenshots/emergency.png) |

Screenshots are generated from demo mode with `npm run screenshots`.

## How we use Gemini

| Where | What Gemini does | Safeguards |
| --- | --- | --- |
| Document extraction (`backend/gemini_extractor.py`) | Reads the extracted text **and** page images (multimodal) and returns structured JSON: document type, values, summary, uncertain fields. | Prompt forbids inventing values; response is parsed into Pydantic models; failures fall back to a "needs review" result; the user approves before saving. |
| Medical assistant (`backend/medical_assistant.py`) | Answers questions using the user's own records as context and cites the source documents. | Only the signed-in user's own records are retrieved; the prompt rules out diagnosis and treatment advice. |
| Doctor visit prep (`backend/doctor_visit_agent.py`) | Summarises selected records into an appointment brief. | Works from records the user picked; deterministic fallback summary if the AI call fails. |
| Health Index (`backend/health_index.py`) | Scores categories from verified records. | Null scores where data is missing, explicit confidence, and a disclaimer on every result. |

## Architecture

```mermaid
flowchart LR
  U[User] --> FE[React + Vite frontend]
  FE -- Supabase JS, RLS --> DB[(Supabase Postgres)]
  FE -- Bearer JWT --> API[FastAPI backend]
  API --> WF

  subgraph WF[LangGraph document workflow]
    direction LR
    E[extract<br/>PyMuPDF / OCR] --> S[upload to storage]
    S --> G[gemini_analyse]
    G --> V[verify]
    V --> O[organise]
    O -- user approves --> SV[save]
  end

  G <--> GEM[Google Gemini API]
  SV --> DB
  S --> ST[(Supabase Storage<br/>private bucket)]
```

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router. Works fully in **demo mode** with sample data and no backend.
- **Backend:** Python, FastAPI, LangGraph, Google Gemini (`google-genai`), PyMuPDF and Tesseract for text extraction.
- **Data:** Supabase Postgres with row-level security on every table, Supabase Auth, and a private Storage bucket with one folder per user. Schema and policies are in [`database/`](database).

## Run it locally

### Quick start: demo mode (no keys needed)

```bash
git clone https://github.com/just-ship-it779/LifeKey-AI.git
cd LifeKey-AI
npm install
npm run dev
```

Open http://localhost:5173 and click **Try Demo Account**.

### Full stack (AI processing, real auth and database)

You need a free [Supabase](https://supabase.com) project and a [Gemini API key](https://aistudio.google.com/app/apikey).

1. In the Supabase SQL editor, run the files in [`database/`](database) in order (`00_` to `05_`).
2. Copy the env templates and fill them in:
   ```bash
   cp .env.example .env
   cp backend/.env.example backend/.env
   ```
3. Start the backend:
   ```bash
   cd backend
   python -m venv venv
   source venv/bin/activate        # Windows: venv\Scripts\activate
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```
4. In another terminal, from the project root: `npm run dev`.

Optional: install [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) for scanned images. More detail, including Windows notes, is in [SETUP.txt](SETUP.txt).

## Tests

| Command | What it checks |
| --- | --- |
| `npm run lint` · `npm run typecheck` | oxlint and TypeScript |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright: signs in to the demo account and opens every page |
| `cd backend && pytest` | API auth, document ownership, text extraction, Health Index (no keys or network needed) |
| `cd backend && ruff check .` | Python lint |

All of these run in [GitHub Actions](.github/workflows/ci.yml) on every pull request.

## Project structure

```text
├── src/                 React app (pages, components, context, lib/ API and Supabase clients)
├── e2e/                 Playwright end-to-end tests
├── backend/
│   ├── main.py          FastAPI routes
│   ├── workflow.py      LangGraph graph; agent_nodes.py holds the nodes
│   ├── gemini_*.py      Gemini client and document extractor
│   ├── medical_assistant.py, doctor_visit_agent.py, health_index.py
│   └── tests/           pytest suite
├── database/            SQL migrations: schema, row-level security, triggers, storage
└── .github/             CI workflow, issue and PR templates
```

## Privacy and security

- Row-level security on every table, so each user can only read and write their own rows.
- Documents are stored in a private bucket, and backend queries that use the service-role key are scoped to the signed-in user.
- Document text is sent to the Gemini API for analysis. **Do not upload real patient data to a demo deployment.**

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md), then open an issue or pull request.

## License

[MIT](LICENSE)
