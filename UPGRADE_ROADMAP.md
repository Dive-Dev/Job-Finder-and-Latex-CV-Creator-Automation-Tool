# JobPulse AI — Upgrade Roadmap

**Goal:** Evolve the existing JobPulse AI platform into a durable, local-first (Ollama primary) job discovery and application preparation assistant handling **100–200 jobs/day** and **20–30 human-approved applications/day** with strict fact validation and zero unauthorized scraping.

---

## Phase 1: Codebase Audit & Architecture Plan (Current)
- Complete full-repo inspection across backend, DB, AI, LaTeX, scrapers, frontend, n8n, and Docker.
- Produce `CODEBASE_AUDIT.md`, `UPGRADE_ROADMAP.md`, `BUILD_PROGRESS.md`, `ARCHITECTURE.md`, and `TEST_REPORT.md`.

## Phase 2: Security, Critical Bug Fixes & Regression Baseline
- **Backend & Security (`app.py`, `sheets/local_db.py`, `Dockerfile`)**:
  - Fix path traversal in `/api/email/send` (`os.path.basename` + `realpath` check).
  - Sanitize `\r`/`\n` in `/api/settings` `.env` writer; add local API key/session guard and restrict CORS.
  - Fix `parse_complex_query` (`country:` parameter mismatch, `OR` operator, `role:` filter).
  - Fix `DB_PATH` to respect `JOBPULSE_DB_PATH` / `/app/data/jobs.db` in Docker; add `.dockerignore` and non-root Docker user.
  - Fix `/api/health` real SQLite + Ollama checks and safe integer parsing.
- **Frontend Stability (`frontend/src/`)**:
  - Fix `inFlightRequests.set()` in `api.js`, `JSON.parse` guard in `JobDetailDrawer.jsx`, SMTP save in `SettingsTab.jsx`, and remaining `#FFF6F4` contrast issues on white surfaces.
- **Test Harness (`tests/`)**:
  - Establish `pytest` baseline covering DB queries, security guards, URL normalization, and LaTeX escaping.

## Phase 3: Core Reliability, Discovery, AI Grounding & Approval Gates
- **Discovery & Freshness (`Discovery Agent`)**:
  - Centralize URL canonicalization, multi-source deduplication (preserving location/req-ID), and posting freshness (`datePosted` / age cutoff).
  - Remove unauthorized LinkedIn cookie/session injection (`LI_AT` / `LINKEDIN_COOKIE`); keep compliant public/API sources (Greenhouse, Lever, Ashby, Workday, Naukri, Arbeitnow, RSS/company portals).
- **Verified Knowledge Base & Grounded AI (`AI Agent`)**:
  - Build a Verified Candidate Knowledge Base schema (claims, metrics, skills, projects) without committed personal PII (`default_profile.json` → anonymized template).
  - Explainable weighted scoring + hard eligibility filters (location, visa/work authorization, seniority, minimum threshold).
  - Strict anti-fabrication resume tailoring + post-LLM fact validator (rejecting unverified skills/metrics/companies).
  - Ollama-first execution with explicit user opt-in before any cloud Gemini fallback; isolated prompt delimiters and strict JSON schema parsing.
- **LaTeX & ATS Quality Checks (`AI Agent` / `Backend Agent`)**:
  - Multi-pass local compilation, `.log` error/overfull-box inspection, page-count check, text-extraction readability check, and disable silent `latexonline.cc` PII upload unless explicitly opted in.
- **Durable Execution & DB Migrations (`Backend Agent`)**:
  - Versioned SQLite migrations, automated SQLite backup/restore, and durable job-run state (`agent_runs`, `checkpoints`, retries, cancellation, resume-on-restart).
- **Mandatory Human Approval & Immutable Snapshots (`Frontend Agent` + `Backend Agent` + `Browser Agent`)**:
  - Remove auto-mark `Applied` on link click and remove `auto_save: true` bypasses.
  - Introduce immutable `application_snapshots` (SHA-256 hash of job + tailored CV + cover letter + target answers) requiring explicit human approval; any material edit invalidates approval.
  - Build `browser_agent/` (Playwright persistent visible profile, pause/resume/stop, checkpoints, CAPTCHA/login handoff) incrementally:
    1. **Milestone 1**: Permitted test career portal / Greenhouse end-to-end (search → JD extract → tailored PDF → form inspect & prep → snapshot approval → human submit).
    2. **Milestone 2**: Lever & Ashby adapters.
    3. **Milestone 3**: LinkedIn (manual user login in visible profile, search, JD extract, Easy Apply prep with human submit).
    4. **Milestone 4**: Naukri, Indeed, Wellfound, and Workday (with manual tenant login handoff).
  - Add Browser Agent dashboard & side-by-side resume diff review screen in React.
- **Recruiter Verification & Analytics (`Discovery Agent` + `Backend Agent` + `Frontend Agent`)**:
  - Real DNS/MX record verification (no fabricated `"Valid MX"` or synthetic fallback contacts), outreach state machine, follow-up reminders, and funnel/operational analytics.

## Phase 4: Integration, Performance & Load Testing (`QA Agent`)
- End-to-end integration tests for 100–200 job ingestion, deduplication, scoring, 20–30 CV builds, snapshot approval/invalidation, and crash recovery.
- Record all results in `TEST_REPORT.md`.

## Phase 5: Documentation & Final Delivery (`Lead Architect`)
- Finalize `ARCHITECTURE.md`, `BUILD_PROGRESS.md`, `TEST_REPORT.md`, and `README.md` with verified commands and operational runbooks.
