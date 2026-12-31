# JobPulse AI — Improvements Applied
> Last updated automatically. All improvements targeting 1000 jobs/day scale.

## ✅ Improvements Applied

### 🗄️ Database Performance
- **DB Indexes** (`sheets/local_db.py`): Added 7 indexes (`canonical_key`, `job_url`, `status`, `match_score`, `created_at`, `company`, `title+company`) for ~100x faster queries at 1000+ jobs scale
- **WAL Mode** (`sheets/local_db.py`): Enabled Write-Ahead Logging + 32MB cache for concurrent read/write without blocking
- **Fixed O(N) scan** (`sheets/local_db.py`): `is_job_present()` now uses indexed SQL `WHERE company LIKE ?` instead of scanning all rows in Python
- **Async score recalc** (`sheets/local_db.py`): `save_user_profile()` now recalculates ATS scores for all jobs in a background daemon thread (non-blocking API response)
- **Pagination** (`app.py`): `/api/jobs` supports `?paginate=true&page=1&per_page=50` to prevent UI freeze with 1000+ jobs

### 🔍 ATS Accuracy
- **300+ skill catalog** (`ai/skill_catalog.py`): New dedicated module with 300+ skills, aliases, synonyms (e.g. "k8s" → "kubernetes", "nodejs" → "node.js"), and weighted importance tiers (1-3)
- **Synonym/alias matching** (`ai/cv_tailor.py`): `calculate_ats_match()` now uses the skill catalog for fuzzy/synonym matching, weighted scoring, and critical-skill penalty
- **Expanded JD skill catalog** (`ai/jd_analyzer.py`): 40 → 120+ skills including Kotlin, Flutter, MLOps, LangChain, Snowflake, ClickHouse, etc.
- **Profile bullet extraction** (`ai/cv_tailor.py`): Skills mentioned in experience bullets are now also counted toward the profile skill set

### 🔧 CV Tailoring
- **STAR-formula fallback** (`ai/cv_tailor.py`): `tailor_bullet_points()` now injects job keywords into bullets even when LLM is offline, instead of returning bullets unchanged
- **Fixed cold outreach placeholder** (`ai/cv_tailor.py`): Removed `[Hiring Manager/Recruiter Name]` placeholder from fallback LinkedIn message

### 🕷️ Scraper Volume & Reliability
- **LinkedIn pagination cap removed** (`scraper/linkedin_scraper.py`): Changed `while start < 50` to proper `max_pages_per_keyword` computation supporting up to 500 results per keyword
- **Retry with exponential backoff** (`scraper/linkedin_scraper.py`): New `_session_get_with_retry()` function handles 429/5xx with 3 retries and random delays
- **User-Agent rotation** (`scraper/linkedin_scraper.py`): Pool of 7 realistic browser UA strings, rotated per request and per retry
- **Deferred company site lookup** (`scraper/linkedin_scraper.py`): `find_company_career_site()` only called when `find_company_sites=True`, avoids blocking the tight scrape loop
- **MCP company list: 9 → 50+ companies** (`scraper/mcp_server.py`): Added Greenhouse, Lever, and Ashby company lists covering Indian (Razorpay, Zepto, BrowserStack, etc.) and global tech companies
- **Workday ATS scraper** (`scraper/mcp_server.py`): New `fetch_workday_jobs()` for 100s of Workday-powered companies
- **Naukri.com scraper** (`scraper/mcp_server.py`): New `fetch_naukri_jobs()` for India's #1 job board, auto-triggered for Indian cities
- **Ashby ATS scraper** (`scraper/mcp_server.py`): New `fetch_ashby_jobs()` for Anthropic, Cohere, Ramp, etc.
- **Fuzzy location matching** (`scraper/mcp_server.py`): "Bengaluru" and "Bangalore" are treated as aliases, with state-level fallback

### 🤖 Autonomous Agent Scaling
- **max_jobs: 12 → 50** (`agent/autonomous_agent.py`): Configurable default raised; pass `max_jobs=200` in mission config for aggressive scraping
- **Google ATS dork as 3rd source** (`agent/autonomous_agent.py`): Agent now runs Google ATS dork search (Greenhouse/Lever/Workday) as a 3rd job source
- **CV tailoring: 5 → 10 jobs** (`agent/autonomous_agent.py`): Tailors top 10 high-match jobs (was top 5)
- **HR discovery: 4 → 8 companies** (`agent/autonomous_agent.py`): Discovers HR contacts at up to 8 companies per run (was 4)

### ⚙️ API Improvements
- **Settings API expanded** (`app.py`): Now saves `LINKEDIN_COOKIE`, `SMTP_HOST/PORT/USER/PASSWORD`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` in addition to Gemini key
- **Scraper health check** (`app.py`): New `GET /api/scraper/health` endpoint tests Greenhouse, Lever, LinkedIn, DuckDuckGo and returns latency + status

---

## 📋 How to Scale to 1000 Jobs/Day

### Strategy A: Aggressive ATS Feed Scraping (Recommended)
Set in mission config:
```json
{
  "max_jobs": 200,
  "target_roles": "Software Engineer, Backend Engineer, Full Stack Engineer, Python Developer",
  "target_location": "Bengaluru, Karnataka, India",
  "use_google_search": true,
  "auto_tailor_cv": true,
  "auto_discover_hr": true
}
```
Run the agent 5x daily → ~1000 jobs/day target.

### Strategy B: Multi-keyword LinkedIn
Each keyword produces ~100 results × 10 keywords = 1000/run.

### Strategy C: Direct ATS Feed (Zero Rate Limit)
MCP server hits Greenhouse/Lever/Naukri official APIs directly with no rate limits.
100 companies × 10 jobs each = 1000+ jobs per sweep.

---

## 🔴 Still To Do (Future Improvements)

1. **1-click apply** — Direct Greenhouse/Lever `POST /applications` integration
2. **Scheduled auto-run** — Cron scheduler UI to run agent on schedule (e.g., every 4 hours)
3. **Bulk deduplication** — Batch import jobs from CSV/Excel with automatic dedup
4. **Email alerts** — SMTP notification on new high-match jobs (score ≥ 90%)
5. **PDF compilation fix** — Async background pdflatex with WebSocket progress
6. **Indeed/Internshala integration** — Additional job boards
7. **Application auto-tracking** — Webhook to detect when applied status changes
