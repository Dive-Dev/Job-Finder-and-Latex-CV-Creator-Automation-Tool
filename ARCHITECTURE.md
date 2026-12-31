# JobPulse AI — Architecture Specification

## 1. Architectural Principles
- **Local-First AI:** Ollama is the primary inference engine; cloud LLMs (Gemini) and external TeX compilers require explicit user opt-in to prevent unintended PII egress.
- **Human-in-the-Loop Governance:** No application is submitted or marked `Applied` without explicit human approval bound to an immutable snapshot hash.
- **Zero Fabrication:** Tailored resumes and cover letters are strictly grounded in a Verified Candidate Knowledge Base and validated post-generation.
- **Platform Compliance:** Only official ATS APIs (Greenhouse, Lever, Ashby, Workday), public feeds (Arbeitnow, Naukri), and permitted form preparation are used—no unauthorized cookie-based scraping or anti-bot bypass.

## 2. System Topology

```mermaid
flowchart LR
    UI["React 18 + Chakra + Tailwind UI\n(frontend/src)"] --> API["Flask / Waitress API\n(app.py)"]
    N8N["n8n Orchestrator\n(n8n/workflows)"] --> API

    API --> ORCH["Durable Task Runner\n(Checkpoints & Retries)"]
    ORCH --> DISC["Discovery & Dedup Engine\n(ATS APIs + Freshness)"]
    ORCH --> AI["AI & Fact Validator\n(Ollama Primary)"]
    ORCH --> LATEX["LaTeX + ATS Verifier\n(Local TeX + PDF Checks)"]
    API --> SNAP["Approval & Snapshot Gate\n(SHA-256 Immutable Hash)"]
    API --> DB["SQLite (jobs.db)\n+ Versioned Migrations & Backups"]
```

## 3. Agent Ownership Boundaries
- **Lead Architect:** Cross-cutting architecture, security boundaries, approval snapshot contract, documentation (`ARCHITECTURE.md`, `UPGRADE_ROADMAP.md`, `BUILD_PROGRESS.md`).
- **Backend Agent:** `app.py`, `sheets/local_db.py`, `sheets/sheets_client.py`, `Dockerfile`, `docker-compose.yml`, durable task runner, migrations, backups.
- **AI Agent:** `ai/*`, `latex/*`, `utils/parser.py`, verified candidate KB, weighted scoring, fact validation, ATS PDF checks.
- **Discovery Agent:** `scraper/*`, URL canonicalization, freshness validation, deduplication, DNS/MX recruiter verification.
- **Browser Agent:** Permitted application form inspection and preparation (read-only/drafting with human handoff).
- **Frontend Agent:** `frontend/src/*`, approval review workflow, analytics dashboard, state sync, code splitting.
- **QA Agent:** `tests/*`, regression, integration, and 100–200 job/day load tests (`TEST_REPORT.md`).

## 4. Personal Browser Agent Architecture (`browser_agent/`)

The `browser_agent/` package isolates Playwright-based visible browser automation from `app.py`, `ai/`, `scraper/`, and `sheets/local_db.py`:

```text
browser_agent/
├── browser_manager.py        # Persistent Playwright Chromium lifecycle (visible, user-owned profile dir)
├── session_manager.py        # Auth/login wall & CAPTCHA/MFA detection; requests manual user takeover
├── browser_controller.py     # Safe navigation, bounded retries, timeouts, pause/resume/stop, screenshots
├── job_search_agent.py       # Preference-driven search orchestration & cross-platform deduplication
├── jd_extractor.py           # Visible DOM/accessibility-tree JD extraction -> reuses ai/jd_analyzer.py
├── form_inspector.py         # Form field discovery, verified KB mapping, unmapped-field flagging
├── application_assistant.py  # Prepares form values & uploads tailored PDF without auto-submitting
├── approval_manager.py       # 10-state lifecycle + SHA-256 immutable snapshot & invalidation
├── browser_recovery.py       # Checkpoints, crash recovery, and human-handoff instructions
└── platform_adapters/
    ├── base.py               # Common adapter interface
    ├── greenhouse.py         # Milestone 1 (Permitted test career portal / Greenhouse first)
    ├── lever.py
    ├── ashby.py
    ├── workday.py
    ├── linkedin.py           # User-logged-in visible session; Easy Apply prep only
    ├── naukri.py
    ├── indeed.py
    └── wellfound.py
```

### 4.1 10-State Application & Approval Lifecycle
`JOB_DISCOVERED` → `JD_ANALYZED` → `JOB_QUALIFIED` → `RESUME_GENERATED` → `DOCUMENTS_VALIDATED` → `FORM_PREPARED` → `REVIEW_PENDING` → `USER_APPROVED` → `USER_SUBMITTED` → `SUBMISSION_VERIFIED`

- **Immutable Snapshot Gate (`approval_manager.py`)**: Approval stores a `SHA-256` digest of `(job_id, job_url, destination, resume_hash, cover_letter_hash, answers_json)`. Any edit to job details, documents, or answers invalidates `USER_APPROVED` back to `REVIEW_PENDING`.
- **Browser Security Model**:
  - Uses a local user-controlled persistent Chromium profile (`--user-data-dir`); JobPulse never reads, logs, or stores passwords, cookies, or tokens.
  - Visible browser (`headless=False`) by default so the user can log in manually, inspect forms, and take over at any time.
  - Immediate pause + human handoff on any CAPTCHA, MFA, Cloudflare challenge, or expired session.
  - Final submission is handed to the user; `USER_SUBMITTED` / `SUBMISSION_VERIFIED` is only recorded after explicit user confirmation or visible platform confirmation.

*(Updated incrementally as Phase 2–5 components are implemented.)*
