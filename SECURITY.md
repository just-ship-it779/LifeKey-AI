# Security Policy

LifeKey AI stores personal medical records, so security reports are taken seriously.

## Reporting a vulnerability

Please **do not open a public issue**. Instead, use GitHub's private
[security advisory form](https://github.com/just-ship-it779/LifeKey-AI/security/advisories/new)
with steps to reproduce and the impact. You should get a reply within 7 days.

## How data is protected

- **Row-level security** is enabled on every user table (`database/02_rls.sql`): users can only read and write their own rows.
- **Documents** live in a private Supabase Storage bucket, in a folder per user (`database/04_storage.sql`).
- **The backend** uses the Supabase service-role key, which bypasses row-level security, so every service-role query filters by the authenticated user's id. `backend/tests/` holds tests for this.
- **Secrets** are read from environment variables only; `.env` files are git-ignored.
- **AI processing:** document text is sent to the Google Gemini API for extraction and answers. Do not use real patient data with a demo or test deployment.

## Supported versions

Only the latest `main` branch receives fixes.
