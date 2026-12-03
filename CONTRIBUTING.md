# Contributing to LifeKey AI

Thanks for helping. This guide covers how to get the app running, how we work, and what a pull request needs.

## Run it locally

The quickest way is demo mode, which needs no API keys:

```bash
npm install
npm run dev          # http://localhost:5173, then "Try Demo Account"
```

For the full stack (AI processing, real auth and database), follow [SETUP.txt](SETUP.txt).

## Workflow

1. Open or pick an issue, so work isn't duplicated.
2. Branch from `main`: `feat/…`, `fix/…`, `docs/…`, `test/…` or `chore/…`.
3. Keep commits small, with [Conventional Commit](https://www.conventionalcommits.org/) messages, e.g. `fix(api): check document owner on approve`.
4. Open a pull request into `main` and fill in the template. CI must pass before merge.

## Checks to run before you push

```bash
# Frontend
npm run lint
npm run build

# Backend (from backend/, inside your virtualenv)
pytest
```

## Rules for this codebase

- **Health data is sensitive.** Never commit real medical documents, `.env` files or keys. Use the synthetic fixtures in `backend/tests/`.
- **Service-role queries bypass row-level security.** Any backend query that uses `SUPABASE_SERVICE_ROLE_KEY` must filter by the caller's `user_id`.
- **AI output is a draft.** Extracted values must stay reviewable by the user before they are saved as verified.
- Do not log document contents or extracted values.

## Reporting bugs and security issues

Use the issue templates for bugs and feature ideas. For security problems, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

By taking part you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
