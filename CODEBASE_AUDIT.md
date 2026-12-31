# JobPulse AI — Codebase Audit (Phase 1)

**Audit Scope:** Full-repository inspection of `app.py`, `sheets/`, `ai/`, `latex/`, `agent/`, `scraper/`, `frontend/src/`, `n8n/`, `Dockerfile`, `docker-compose.yml`, and `requirements.txt`.

---

## 1. Critical Security & Safety Findings

1. **Arbitrary File Exfiltration via Path Traversal (`/api/email/send`)**
   - `app.py:1294-1297` joins `OUTPUT_DIR` with `attachment_name` without `os.path.basename()`, allowing `../.env` or `../jobs.db` to be attached and emailed.
2. **`.env` Injection (`/api/settings`)**
   - `app.py:1053-1099` writes raw `str(value).strip()` into `.env` without stripping `\r`/`\n`, enabling arbitrary environment variable injection.
3. **Unauthenticated Mutating API & Wildcard CORS**
   - All endpoints (`/api/settings`, `/api/email/send`, `/api/agent/*`, `/api/jobs*`, `/api/profile*`) have zero authentication; `app.py:63-68` sets `Access-Control-Allow-Origin: *`.
   - `frontend/src/components/LoginModal.jsx:27-43` is persona-only (no password/session/token), and `frontend/src/api.js` ignores `jobpulse_user_id`.
4. **Hardcoded Personal PII & Demo Artifacts Committed in Repo**
   - `latex/default_profile.json:2-179` and `frontend/src/components/ProfileTab.jsx:62-90` contain real personal PII (name, email, phone, work history, LinkedIn/GitHub).
   - `jobs.db` (516 KB) is tracked at repo root; `creds.json` and `.env` are 0-byte files; no `.dockerignore` exists (`Dockerfile:30` `COPY . .` copies repo secrets/git into images).
5. **Silent Cloud PII Leakage from Local-First Ollama Flow**
   - `ai/local_llm.py:230-242` silently falls back from `ollama` → `local_openai` → cloud `gemini` when `GEMINI_API_KEY` is present, sending candidate PII/JDs to an external API without consent.
   - `latex/pdf_compiler.py:66-102` uploads full `.tex` files (with PII) to `https://latexonline.cc` when local TeX is missing.
6. **Unauthorized / Fragile LinkedIn Session Cookie Handling**
   - `scraper/linkedin_scraper.py:33-55, 330-348` injects `LI_AT`/`LINKEDIN_COOKIE` with a dummy `JSESSIONID` (`"ajax:0000000000000000000"`) and calls `session.get` directly in `scrape_single_linkedin_job` bypassing retry/rate-limit logic.
7. **Missing Human-in-the-Loop Approval & Auto-Marking Applied**
   - `PipelineTab.jsx:666-676` and `JobDetailDrawer.jsx:269-273` mark jobs `Applied` on external link click without confirmation or platform confirmation.
   - `OutreachModal.jsx:86-138` sends SMTP emails immediately on click, pre-filled with unverified `predicted_email` guesses.
   - `DiscoveryTab.jsx:106` hardcodes `auto_save: true`.

---

## 2. High-Priority Bugs & Data Integrity Debt

1. **SQLite Query Crash (`sheets/local_db.py:502-504`)**
   - `parse_complex_query` appends `"(location LIKE ? OR description LIKE ?)"` (2 placeholders) with only 1 parameter on `country:<val>`, crashing with `sqlite3.ProgrammingError`. `OR` behaves identically to `AND` (`L546-549`), and `role:` is stripped (`L489`) without handling.
2. **Data Loss in Deduplication & Google Sheets Sync**
   - `sheets/local_db.py:451-457` merges `description`/`career_page_url` in memory but only persists `notes` and `canonical_key`. `compute_canonical_key` (`L59-68`) ignores location/req-ID, risking collapsing distinct roles.
   - `sheets/sheets_client.py:105-125` calls `sheet.clear()` before `append_rows()`, risking total remote data loss on failure, and uses deprecated `oauth2client`.
3. **Docker Volume Mismatch & Missing Backups**
   - `sheets/local_db.py:9` writes to `/app/jobs.db` while `docker-compose.yml:23` mounts `db_data:/app/data`. No backup or versioned migration mechanism exists.
4. **Fact Fabrication & Prompt Injection Risks in AI Modules**
   - `ai/cv_tailor.py:222-296` has no anti-fabrication guard or post-LLM verification; its heuristic fallback injects JD skills into candidate bullets even if absent from profile.
   - `ai/cover_letter_tailor.py:53-117`, `ai/jd_analyzer.py:134-137`, and `agent/company_researcher.py:128-164` fabricate generic bullets/skills/clients in fallbacks.
   - External JD/HTML text is interpolated unescaped into all LLM prompts without delimiters.
   - `utils/parser.py:26-47` (`clean_json`) uses greedy regex and returns a hardcoded dict even when callers expect a list.
5. **PDF Compilation & Cache Bugs (`latex/pdf_compiler.py`)**
   - Single-pass compilation ignores `returncode`/`.log` errors, leaves `.aux`/`.log` artifacts in `output/`, and returns `"pdf_compiled": True` (`"cached"`) on failed builds if an old PDF exists (`L105-111`).
   - `latex/cover_letter_generator.py:38-43` omits `escape_latex()` on URLs; `latex/template.tex:6` uses `9pt` on `article` (silently ignored).
6. **Non-Durable Agent Execution & Thread Safety (`agent/autonomous_agent.py`)**
   - Mission state is in-memory only (`_global_agent`), running in a `daemon=True` thread; restarts lose all progress.
   - Stopping during Phase 3 (`L382-388`) skips `save_jobs_batch(evaluated_jobs)`.
   - `ThreadPoolExecutor(max_workers=5)` with `timeout=10` against local Ollama causes contention/timeouts.
7. **Recruiter Verification & Scraper Gaps (`scraper/`)**
   - `scraper/people_intelligence.py:62, 100, 191-219` hardcodes `"Valid MX Records"` without DNS/MX checks and fabricates 3 synthetic contacts when DuckDuckGo returns nothing.
   - `scraper/mcp_server.py` mutates `_FAILED_ATS_ENDPOINTS` without a lock; `scraper/company_scraper.py` writes `company_lookups_cache.json` unsynchronized from threads.
8. **Frontend State Sync, Contrast & Bundle Debt (`frontend/src/`)**
   - `frontend/src/api.js:15-44` never calls `inFlightRequests.set(...)`, breaking GET deduplication.
   - `JobDetailDrawer.jsx:47-48` calls `JSON.parse` without `try/catch`.
   - `SettingsTab.jsx` has no save handler for SMTP credentials (`loadSettings` never loads `sheetName`/`geminiKey`).
   - `App.jsx` fetches `/api/stats` but never uses it; `TopBar.jsx` and `DiscoveryTab.jsx` display static status badges; `App.jsx` lacks `React.lazy`/ErrorBoundary.
   - Residual `color="#FFF6F4"` on white/gray.50 inputs/texts in `LoginModal`, `SettingsTab`, `ContactsTab`, `ProfileTab`, `AgentTab`, `JobDetailDrawer`, and `OutreachModal`.
9. **Zero Automated Tests**
   - No `tests/` directory, unit tests, integration tests, or load tests exist.
