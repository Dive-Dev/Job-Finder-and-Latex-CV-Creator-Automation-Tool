# JobPulse AI — Local-First Job Discovery, Resume Tailoring & Browser Assistant

[![Python 3.10+](https://img.shields.io/badge/python-3.10+-blue.svg)](https://www.python.org/downloads/)
[![Flask](https://img.shields.io/badge/backend-Flask%20%2B%20Waitress-black.svg)](https://palletsprojects.com/p/flask/)
[![React](https://img.shields.io/badge/frontend-React%2018%20%2B%20Chakra%20UI-2563EB.svg)](https://reactjs.org/)
[![Ollama](https://img.shields.io/badge/AI-Ollama%20Local--First-111827.svg)](https://ollama.com/)
[![Playwright](https://img.shields.io/badge/browser-Playwright%20%2B%20Chrome%20CDP-2563EB.svg)](https://playwright.dev/python/)

**JobPulse AI** is a local-first AI job discovery, ATS resume tailoring, and human-in-the-loop browser application assistant. It runs locally with SQLite (`jobs.db`), local Ollama LLMs, LaTeX/PDF resume generation, and a real Google Chrome browser session connected via Playwright CDP.

---

## Core Capabilities

### 1. Progress Dashboard & Clean Light/Dark UI
- **Progress Overview (`#/dashboard`)**: Tracks discovered jobs, analyzed JDs, tailored resumes, applications awaiting approval, verified submissions, and daily application goals.
- **Lo-Fi Focus Audio**: Built-in Web Audio lo-fi ambient toggle in the top bar and dashboard.
- **Light & Dark Themes**: Accessible Light mode (`#FFFFFF` surfaces, `#111827` text, `#2563EB` primary buttons with `#FFFFFF` text) and Dark mode (`#0B0F19` / `#111827` / `#1E293B` surfaces with high-contrast text, icons, inputs, and dropdowns).

### 2. Job Discovery & Autonomous Search Agent (`#/discovery`, `#/agent`)
- **Multi-Source Discovery**: Searches Greenhouse, Lever, Ashby, Workday, Naukri, LinkedIn Guest API (with DuckDuckGo fallback on rate limits), and company career sites.
- **Location Scoping (`Specific City / Place` vs `Country-wide`)**:
  - Target a single city/state (e.g., `Bengaluru, Karnataka, India`) to exclude other cities, foreign postings, and generic `Remote` listings — or switch to `India` (Country-wide) to include all Indian cities.
- **Strict Eligibility & Experience Gate (`ai/cv_tailor.py`)**:
  - Enforces candidate experience targets (e.g., `0-2 years` entry-level: filters out `Senior`, `II`, `III`, `SDE 2`, `3+ years`, `2-5 years`) and excluded core skills (e.g., `Java`, `Go`, `Terraform`, `Kubernetes`).
- **Latest-Posted Sorting**: Extracts `posted_date` across LinkedIn (`sortBy=DD`), Greenhouse, Lever, and Naukri, and sorts results newest-first.
- **Deduplication**: Canonical key, URL, and normalized `(company, title)` checks prevent duplicate entries in `jobs.db`.

### 3. Verified Candidate Knowledge Base & Resume Tailoring (`#/latex`, `#/coverletter`, `#/profile`)
- **Verified KB (`ai/fact_validator.py`)**: Grounds all tailoring and form answers in your verified profile, experience, projects, skills, and declarations — never fabricating metrics, employment history, or sensitive declarations.
- **LaTeX CV & Cover Letter Studio**: Generates job-specific `.tex` resumes and cover letters, escapes LaTeX special characters, compiles local ATS PDFs (`latex/pdf_compiler.py`), and supports 1-click Overleaf export.
- **Document Preview**: View tailored resumes and cover letters per job directly in the Pipeline Drawer (`JobDetailDrawer`) and Browser Assistant (`BrowserAgentTab`).

### 4. Browser Assistant & Mandatory Human Approval (`#/browser`)
- **Native Chrome + Playwright CDP (`browser_agent/browser_manager.py`)**:
  - Launches your local Google Chrome (or Edge fallback) with an isolated persistent profile (`output/browser_profile`) and connects Playwright over CDP (`http://127.0.0.1:9222`) for normal browser speed, hardware acceleration, and standard site login compatibility.
  - Auto-opens `http://127.0.0.1:5000/#/browser` when the server starts.
- **Immutable Approval Gate (`browser_agent/approval_manager.py`)**:
  - Workflow: `JOB_DISCOVERED` → `JD_ANALYZED` → `JOB_QUALIFIED` → `RESUME_GENERATED` → `DOCUMENTS_VALIDATED` → `REVIEW_PENDING` → `USER_APPROVED` → `USER_SUBMITTED` → `SUBMISSION_VERIFIED`.
  - Approval binds to a SHA-256 snapshot of the job, destination URL, documents, and answers; any material change invalidates prior approval.
  - **Never auto-submits** — you always review and click Submit yourself.
- **Platform & Career Site Handling**:
  - **LinkedIn (`browser_agent/platform_adapters/linkedin.py`)**: Handles both **Easy Apply** multi-step modals (filling steps, uploading resume PDF, clicking `Next`/`Review`, and stopping before `Submit application`) and **External Apply** (opening the company career portal tab and handing off to auto-fill).
  - **Company Career Sites (`browser_agent/application_assistant.py`)**: Automatically clicks `Apply` / `Apply for this job` if only the JD is shown, or starts filling immediately if the form is already open. Supports Greenhouse, Lever, Ashby, Workday, Naukri, Indeed, Wellfound, and custom portals, including React `combobox` dropdowns and PDF resume upload.
- **Login / OIDC / Challenge Wait & Auto-Resume (`browser_agent/session_manager.py`)**:
  - Detects login walls, OIDC/SSO redirects (e.g., `login.ibm.com`, `/oidc/`, `/sso/`), CAPTCHAs, and MFA prompts; notifies you in the UI and waits up to `90s` in Chrome, then automatically resumes filling once you sign in.
- **User-Input Learning & Prompting**:
  - Prompts you in both the JobPulse UI and the in-browser floating HUD whenever fields are unanswered or a portal cannot be understood.
  - Observes your manual `change`/`blur` edits in Chrome (skipping passwords/OTPs/cards) and saves them to `learned_answers` in `jobs.db` so future applications fill those questions automatically.
- **`Ctrl+X` Instant Emergency Stop**:
  - Displays a floating **`JobPulse AI Active • Press Ctrl+X to Stop`** HUD pill in Chrome; pressing `Ctrl+X` (or clicking the pill) immediately halts automation and returns full manual control.
- **Batch Queue**: Prepare, approve, and open/auto-fill up to 10 selected jobs in separate Chrome tabs.

### 5. Local AI (Ollama Auto-Start), Recruiter Outreach & Pipeline (`#/pipeline`, `#/contacts`, `#/ai`, `#/prep`, `#/settings`)
- **Ollama Auto-Start (`ai/local_llm.py`)**: Automatically detects `ollama.exe` and starts `ollama serve` on `http://localhost:11434` when JobPulse boots (using your local models such as `qwen2.5:0.5b` / `qwen2.5vl:3b`), with heuristic offline fallback if no LLM is present.
- **Pipeline Tracker**: Dense spreadsheet view and Kanban board with batch status updates, delete, and document previews.
- **Recruiter & Referral Finder**: Finds HR/recruiter contacts, predicts corporate email patterns, and drafts outreach pitches with optional SMTP dispatch.

---

## Project Architecture

```text
Job Finder and Latex CV Creator Automation Tool/
├── app.py                        # Flask + Waitress API server, Chromium & Ollama startup
├── main.py                       # CLI & Web UI launcher
├── jobs.db                       # Local SQLite database (jobs, profiles, snapshots, learned_answers)
├── requirements.txt              # Python dependencies
├── .env.example                  # Optional environment configuration
│
├── ai/
│   ├── local_llm.py              # Ollama auto-start, LM Studio & Gemini client
│   ├── jd_analyzer.py            # JD extraction & skill parsing
│   ├── cv_tailor.py              # ATS match, location_matches, eligibility gate, latest-posted sort
│   └── fact_validator.py         # Verified KB (including learned_answers) & anti-fabrication guard
│
├── agent/
│   └── autonomous_agent.py       # 6-phase durable autonomous discovery & tailoring pipeline
│
├── browser_agent/
│   ├── browser_manager.py        # Native Chrome/Edge CDP launcher + persistent profile manager
│   ├── browser_controller.py     # Retry, pause, resume, stop controls
│   ├── session_manager.py        # Login, OIDC/SSO, CAPTCHA & MFA gate detection
│   ├── approval_manager.py       # SHA-256 snapshot approval & state machine
│   ├── application_assistant.py  # Form filler, Apply-click, login wait, Ctrl+X HUD & input learner
│   ├── form_inspector.py         # Field mapping without fabricating sensitive declarations
│   └── platform_adapters/        # LinkedIn (Easy + External Apply), Greenhouse, Lever, Ashby, Workday, Naukri, Indeed, Wellfound
│
├── scraper/
│   ├── linkedin_scraper.py       # LinkedIn Guest API (entry-level & latest-first) + DDG fallback
│   ├── mcp_server.py             # Greenhouse, Lever, Ashby, Workday, Naukri, Arbeitnow feeds
│   ├── mcp_scraper.py            # Strict location-filtered MCP client
│   ├── company_scraper.py        # Company career site crawler
│   ├── google_scraper.py         # ATS dork search
│   └── recruiter_finder.py       # HR & referral contact discovery
│
├── latex/
│   ├── master_resume.tex         # Candidate master LaTeX resume
│   ├── cv_generator.py           # LaTeX resume & cover letter generator
│   └── pdf_compiler.py           # Local ATS PDF compiler (pdflatex/tectonic/Playwright fallback)
│
├── sheets/
│   ├── local_db.py               # SQLite persistence, migrations, backups, learned_answers
│   └── sheets_client.py          # Optional Google Sheets sync (gspread)
│
├── email_engine/
│   └── mailer.py                 # Optional SMTP referral mailer
│
├── frontend/                     # React 18 + Chakra UI v2 + Vite SPA (built to frontend/dist)
│   └── src/components/           # DashboardTab, BrowserAgentTab, DiscoveryTab, AgentTab, PipelineTab, etc.
│
└── tests/                        # Unit, security, approval-gate, load & adapter test suites
```

---

## Quick Start

### 1. Prerequisites
- **Python 3.10+**
- **Google Chrome** (or Microsoft Edge)
- **Playwright** (`pip install playwright && playwright install chromium`)
- **Ollama** (optional, auto-started at `http://localhost:11434` if installed)
- **Node.js 18+** (only needed if rebuilding `frontend/`)

### 2. Install & Run
```bash
git clone https://github.com/Dive-Dev/Job-Finder-and-Latex-CV-Creator-Automation-Tool.git
cd "Job Finder and Latex CV Creator Automation Tool"

pip install -r requirements.txt
python app.py
```
`python app.py` starts the Waitress WSGI server on `http://127.0.0.1:5000`, auto-starts Ollama if installed, and opens Chrome to `http://127.0.0.1:5000/#/browser`.

### 3. Rebuilding the Frontend (Optional)
```bash
cd frontend
npm install
npm run build
```

---

## Optional Credentials & Configuration (`.env` / Settings Tab)

JobPulse AI works locally out of the box with SQLite and Ollama — **no credentials are required** for job discovery, resume tailoring, or browser auto-fill.

| Integration | Required Credentials | Where to Configure |
|---|---|---|
| **Google Sheets Sync** *(Optional)* | Google Cloud Service Account JSON saved as `creds.json` (with Google Sheets & Drive APIs enabled, sheet shared with `client_email`) | `creds.json` + `.env` (`GOOGLE_SHEET_NAME`) or **Settings** |
| **Email Outreach** *(Optional)* | `SMTP_HOST`, `SMTP_PORT` (`587`), `SMTP_USER`, `SMTP_PASSWORD` (16-char Gmail App Password) | **Settings → Email Outreach** or `.env` |
| **Gemini Fallback** *(Optional)* | `GEMINI_API_KEY` | **Settings** or `.env` |
| **LinkedIn / Career Portals** | None stored — log in manually once inside the persistent Chrome window (`output/browser_profile`) | Visible Chrome browser |

---

## Running Tests

```bash
python -m unittest discover -s tests -v
```

Covers database integrity & backups, path-traversal & newline-injection security, eligibility & fact validation, PDF/ATS checks, SHA-256 approval snapshot gating, all 8 platform adapters, and 150-job load testing.

---

## Safety Guarantees
- **Mandatory Human Approval**: No application is ever submitted without `USER_APPROVED` + valid snapshot hash, and the browser assistant never clicks `Submit`.
- **No Credential Harvesting**: Passwords, session cookies, OTPs, and sensitive tokens are never logged, stored, or learned.
- **No Gate Bypassing**: CAPTCHAs, MFA, and login walls always pause and hand control to you.

---

## License
MIT License — see [LICENSE](LICENSE).
