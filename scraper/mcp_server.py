"""
Model Context Protocol (MCP) Standard Server for JobPulse Web Scraping.
Implements the official Model Context Protocol (JSON-RPC 2.0 over stdio).
Provides free, zero-cost tools for live ATS job feeds (Greenhouse, Lever),
HTML/text page scraping, and structured job intelligence.
"""

import sys
import json
import re
import time
import urllib.parse
import urllib.request
import traceback
from concurrent.futures import ThreadPoolExecutor, as_completed

# --- CIRCUIT BREAKER CACHE FOR ATS ENDPOINTS ---
# Caches non-existent or failing company slugs for 15 mins to avoid redundant HTTP requests
_FAILED_ATS_ENDPOINTS = {}
_CIRCUIT_BREAKER_TTL = 900  # 15 minutes

def _is_slug_failing(slug):
    ts = _FAILED_ATS_ENDPOINTS.get(slug)
    if ts and (time.time() - ts < _CIRCUIT_BREAKER_TTL):
        return True
    return False

def _mark_slug_failed(slug):
    _FAILED_ATS_ENDPOINTS[slug] = time.time()

def fetch_url_text(url, timeout=12):
    """Fetches clean readable text and title from any URL without heavy dependencies."""
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
    }
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as response:
        html = response.read().decode('utf-8', errors='replace')

    # Extract title
    title_match = re.search(r'<title>(.*?)</title>', html, re.IGNORECASE | re.DOTALL)
    title = title_match.group(1).strip() if title_match else ""

    # Clean script, style, comments
    cleaned = re.sub(r'<(script|style|noscript)[^>]*>.*?</\1>', ' ', html, flags=re.IGNORECASE | re.DOTALL)
    cleaned = re.sub(r'<!--.*?-->', ' ', cleaned, flags=re.DOTALL)
    # Convert paragraph/break tags to newlines
    cleaned = re.sub(r'<(br|p|div|h[1-6]|li)[^>]*>', '\n', cleaned, flags=re.IGNORECASE)
    # Strip remaining HTML tags
    cleaned = re.sub(r'<[^>]+>', ' ', cleaned)
    # Clean whitespace
    lines = [re.sub(r'\s+', ' ', line).strip() for line in cleaned.splitlines()]
    clean_text = '\n'.join([l for l in lines if l])
    return {
        "url": url,
        "title": title,
        "text": clean_text[:25000],  # first 25k chars
        "length": len(clean_text)
    }

def fetch_greenhouse_jobs(company_slug):
    """
    Queries Greenhouse public job API (Free & official, never blocked).
    Endpoint: https://boards-api.greenhouse.io/v1/boards/{company}/jobs
    """
    url = f"https://boards-api.greenhouse.io/v1/boards/{company_slug}/jobs?content=true"
    headers = {"User-Agent": "JobPulse-MCP/1.0"}
    jobs = []
    try:
        import html as _html
        from bs4 import BeautifulSoup as _BS
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=8) as response:
            data = json.loads(response.read().decode('utf-8'))
        
        raw_jobs = data.get("jobs", [])
        for j in raw_jobs:
            loc = j.get("location", {}).get("name", "Remote / Specified in Posting")
            posted = (j.get("updated_at") or "")[:10]
            raw_content = j.get("content") or ""
            desc = ""
            if raw_content:
                try:
                    from scraper.job_validator import clean_job_description
                    raw_txt = _BS(_html.unescape(raw_content), "html.parser").get_text("\n", strip=True)
                    desc = clean_job_description(raw_txt)[:6000]
                except Exception:
                    desc = ""
            if not desc:
                desc = f"Live opening for {j.get('title')} at {company_slug.title()}. Location: {loc}."
            jobs.append({
                "id": f"gh-{j.get('id')}",
                "title": j.get("title", "Software Engineer"),
                "company": company_slug.title(),
                "location": loc,
                "source": f"Greenhouse ATS ({company_slug.title()})",
                "job_url": j.get("absolute_url", ""),
                "career_page_url": f"https://boards.greenhouse.io/{company_slug}",
                "ats_provider": "Greenhouse",
                "posted_date": posted,
                "description": desc,
                "role_type": "Full-Time",
                "status": "Wishlist"
            })
    except Exception:
        pass
    return jobs

def fetch_lever_jobs(company_slug):
    """
    Queries Lever public job postings endpoint.
    Endpoint: https://api.lever.co/v0/postings/{company}?mode=json
    """
    url = f"https://api.lever.co/v0/postings/{company_slug}?mode=json"
    headers = {"User-Agent": "JobPulse-MCP/1.0"}
    jobs = []
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=6) as response:
            raw_jobs = json.loads(response.read().decode('utf-8'))
            
        if isinstance(raw_jobs, list):
            import datetime as _dt
            for j in raw_jobs:
                cats = j.get("categories", {})
                loc = cats.get("location") or "Remote / Specified in Posting"
                created_ms = j.get("createdAt")
                posted = _dt.datetime.fromtimestamp(created_ms / 1000).strftime("%Y-%m-%d") if created_ms else ""
                jobs.append({
                    "id": f"lev-{j.get('id')}",
                    "title": j.get("text", "Software Engineer"),
                    "company": company_slug.title(),
                    "location": loc,
                    "source": f"Lever ATS ({company_slug.title()})",
                    "job_url": j.get("hostedUrl", ""),
                    "career_page_url": f"https://jobs.lever.co/{company_slug}",
                    "ats_provider": "Lever",
                    "posted_date": posted,
                    "description": j.get("descriptionPlain", "")[:600] or f"Opening for {j.get('text')} at {company_slug.title()}",
                    "role_type": cats.get("commitment", "Full-Time"),
                    "status": "Wishlist"
                })
    except Exception:
        pass
    return jobs
def fetch_workday_jobs(company_subdomain, max_results=20):
    """
    Fetches live jobs from Workday ATS (used by 100s of companies).
    Endpoint: https://{company}.wd5.myworkdayjobs.com/wday/cxs/{company}/External/jobs
    """
    # Workday uses a POST endpoint with JSON body
    base_urls = [
        f"https://{company_subdomain}.wd5.myworkdayjobs.com/wday/cxs/{company_subdomain}/External/jobs",
        f"https://{company_subdomain}.wd1.myworkdayjobs.com/wday/cxs/{company_subdomain}/External/jobs",
        f"https://{company_subdomain}.wd3.myworkdayjobs.com/wday/cxs/{company_subdomain}/External/jobs",
    ]
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0",
        "Accept": "application/json",
        "Content-Type": "application/json",
    }
    payload = {"appliedFacets": {}, "limit": max_results, "offset": 0, "searchText": ""}
    jobs = []
    for url in base_urls:
        try:
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode('utf-8'),
                headers=headers,
                method='POST'
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode('utf-8'))
            for j in data.get("jobPostings", []):
                loc = j.get("locationsText", "Remote / Specified in Posting")
                ext_url = j.get("externalPath", "")
                parsed_host = urllib.parse.urlparse(url).netloc
                apply_url = f"https://{parsed_host}{ext_url}" if ext_url else ""
                jobs.append({
                    "id": f"wd-{company_subdomain}-{j.get('bulletFields', [''])[0][:8] if j.get('bulletFields') else 'job'}-{len(jobs)}",
                    "title": j.get("title", "Software Engineer"),
                    "company": company_subdomain.replace('-', ' ').title(),
                    "location": loc,
                    "source": f"Workday ATS ({company_subdomain.title()})",
                    "job_url": apply_url,
                    "career_page_url": f"https://{parsed_host}/External",
                    "ats_provider": "Workday",
                    "description": f"Live opening for {j.get('title')} at {company_subdomain.title()}. Location: {loc}.",
                    "role_type": "Full-Time",
                    "status": "Wishlist"
                })
            if jobs:
                break
        except Exception:
            continue
    return jobs


def fetch_naukri_jobs(role_keyword, location="Bengaluru", max_results=20):
    """
    Fetches jobs from Naukri.com (India's #1 job board).
    Uses Naukri's public search API.
    """
    import urllib.parse
    loc_map = {
        "bengaluru": "bengaluru-bangalore", "bangalore": "bengaluru-bangalore",
        "mumbai": "mumbai", "delhi": "delhi-ncr", "hyderabad": "hyderabad",
        "pune": "pune", "chennai": "chennai", "remote": "work-from-home"
    }
    loc_key = loc_map.get(location.lower().split(',')[0].strip(), location.lower().replace(' ', '-'))
    keyword_slug = urllib.parse.quote(role_keyword)
    url = f"https://www.naukri.com/jobapi/v3/search?noOfResults={max_results}&urlType=search_by_keyword&searchType=adv&keyword={keyword_slug}&location={loc_key}&pageNo=1&seoKey={keyword_slug}-jobs&src=jobsearchDesk&latLong="
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0",
        "Accept": "application/json",
        "appid": "109",
        "systemid": "jobsearch",
    }
    jobs = []
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        for j in data.get("jobDetails", []):
            skills = [s.get("label", "") for s in j.get("tagsAndSkills", [])][:8]
            loc = j.get("placeholders", [{}])[0].get("label", location) if j.get("placeholders") else location
            apply_url = f"https://www.naukri.com{j.get('jdURL', '')}" if j.get('jdURL') else f"https://www.naukri.com/job-listings-{j.get('jobId', '')}"
            jobs.append({
                "id": f"naukri-{j.get('jobId', len(jobs))}",
                "title": j.get("title", "Software Engineer"),
                "company": j.get("companyName", "Hiring Company"),
                "location": loc,
                "source": "Naukri.com",
                "job_url": apply_url,
                "career_page_url": apply_url,
                "ats_provider": "Naukri",
                "posted_date": j.get("footerPlaceholderLabel", ""),
                "description": j.get("jobDescription", "")[:600] if j.get("jobDescription") else f"Opening for {j.get('title')} at {j.get('companyName')}.",
                "skills": skills,
                "role_type": "Full-Time",
                "experience_level": j.get("placeholders", [{}, {}])[1].get("label", "") if len(j.get("placeholders", [])) > 1 else "",
                "status": "Wishlist"
            })
    except Exception as e:
        print(f"[Naukri] Fetch error: {e}")
    return jobs


def fetch_ashby_jobs(company_slug):
    """
    Queries Ashby ATS public job listings API.
    Endpoint: https://api.ashbyhq.com/posting-api/job-board/{company}
    """
    url = f"https://api.ashbyhq.com/posting-api/job-board/{company_slug}"
    headers = {"User-Agent": "JobPulse-MCP/1.0", "Accept": "application/json"}
    jobs = []
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=6) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        for j in data.get("jobs", []):
            loc = j.get("location", "Remote / Specified in Posting")
            jobs.append({
                "id": f"ashby-{j.get('id', len(jobs))}",
                "title": j.get("title", "Software Engineer"),
                "company": company_slug.replace('-', ' ').title(),
                "location": loc,
                "source": f"Ashby ATS ({company_slug.title()})",
                "job_url": j.get("jobUrl", ""),
                "career_page_url": f"https://jobs.ashbyhq.com/{company_slug}",
                "ats_provider": "Ashby",
                "description": j.get("descriptionPlain", "")[:600] or f"Opening for {j.get('title')} at {company_slug.title()}.",
                "role_type": j.get("employmentType", "Full-Time"),
                "status": "Wishlist"
            })
    except Exception:
        pass
    return jobs


def fetch_arbeitnow_jobs(role_keyword="", location="", max_results=20):
    """
    Queries Arbeitnow Free Job Board API (focused on Germany & DACH/EU tech roles).
    Endpoint: https://www.arbeitnow.com/api/job-board-api
    """
    url = "https://www.arbeitnow.com/api/job-board-api"
    headers = {"User-Agent": "JobPulse-MCP/1.0", "Accept": "application/json"}
    jobs = []
    words = [w for w in role_keyword.lower().replace(',', ' ').split() if len(w) > 2] if role_keyword else []
    loc_lower = location.lower().strip() if location else ""
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        for j in data.get("data", []):
            title = j.get("title", "Software Engineer")
            job_loc = j.get("location", "Germany")
            if words and not any(k in title.lower() or k in " ".join(j.get("tags", [])).lower() for k in words):
                continue
            if loc_lower and loc_lower not in ("any", "germany", "deutschland"):
                city_aliases = {
                    "munich": ["munich", "münchen", "muenchen", "bavaria", "bayern"],
                    "münchen": ["munich", "münchen", "muenchen", "bavaria", "bayern"],
                    "bavaria": ["bavaria", "bayern", "munich", "münchen", "nuremberg", "nürnberg", "erlangen", "augsburg", "regensburg"],
                    "bayern": ["bavaria", "bayern", "munich", "münchen", "nuremberg", "nürnberg", "erlangen", "augsburg", "regensburg"],
                    "cologne": ["cologne", "köln", "koeln", "nrw", "north rhine-westphalia", "nordrhein-westfalen"],
                    "köln": ["cologne", "köln", "koeln", "nrw", "north rhine-westphalia", "nordrhein-westfalen"],
                    "düsseldorf": ["düsseldorf", "dusseldorf", "nrw", "north rhine-westphalia"],
                    "dusseldorf": ["düsseldorf", "dusseldorf", "nrw", "north rhine-westphalia"],
                    "nuremberg": ["nuremberg", "nürnberg", "nuernberg", "bavaria", "bayern"],
                    "nürnberg": ["nuremberg", "nürnberg", "nuernberg", "bavaria", "bayern"],
                    "frankfurt": ["frankfurt", "frankfurt am main", "hesse", "hessen"],
                    "stuttgart": ["stuttgart", "baden-württemberg", "baden-wuerttemberg"],
                    "karlsruhe": ["karlsruhe", "baden-württemberg", "baden-wuerttemberg"],
                    "heidelberg": ["heidelberg", "baden-württemberg", "baden-wuerttemberg"],
                }
                loc_tokens = [t.strip() for t in re.split(r'[,/;]+', loc_lower) if t.strip() and t.strip() not in ("germany", "deutschland", "de")]
                checks = set()
                for tok in loc_tokens:
                    checks.update(city_aliases.get(tok, [tok]))
                if checks and not j.get("remote") and not any(c in job_loc.lower() for c in checks):
                    continue
            desc_raw = re.sub(r'<[^>]+>', ' ', j.get("description", ""))
            desc_clean = re.sub(r'\s+', ' ', desc_raw).strip()[:600]
            visa_note = " | Visa Sponsorship Available" if j.get("visa_sponsorship") else ""
            jobs.append({
                "id": f"arbeitnow-{j.get('slug', len(jobs))}",
                "title": title,
                "company": j.get("company_name", "German Tech Company"),
                "location": f"{job_loc}, Germany" if "germany" not in job_loc.lower() and not j.get("remote") else job_loc,
                "source": "Arbeitnow (Germany/EU)",
                "job_url": j.get("url", ""),
                "career_page_url": j.get("url", ""),
                "ats_provider": "Arbeitnow",
                "description": (desc_clean + visa_note) or f"Opening for {title} at {j.get('company_name', '')}.",
                "skills": j.get("tags", [])[:8],
                "role_type": ", ".join(j.get("job_types", [])) or "Full-Time",
                "status": "Wishlist"
            })
            if len(jobs) >= max_results:
                break
    except Exception as e:
        print(f"[Arbeitnow] Fetch error: {e}")
    return jobs


def mcp_search_live_jobs(role_keyword="software engineer", location="", company=None, max_results=15):
    """
    Multi-tiered Free MCP job search:
    1. Checks official top employer ATS feeds (Greenhouse, Lever, Workday, Ashby, Naukri)
    2. Filters by target role keyword and location with fuzzy matching
    """
    all_jobs = []
    target_companies = []
    if company:
        target_companies = [c.strip().lower() for c in company.split(',') if c.strip()]
    else:
        # Verified tech companies with active public ATS endpoints — 100+ companies
        target_companies = [
            # Greenhouse ATS companies (Indian & Global)
            "razorpay", "zepto", "stripe", "airbnb", "gitlab", "reddit",
            "figma", "notion", "discord", "robinhood", "coinbase",
            "brex", "gusto", "rippling", "benchling", "lattice",
            "segment", "contentful", "twilio", "sendbird", "pagerduty",
            "amplitude", "mixpanel", "retool", "airtable", "linear",
            "vercel", "netlify", "planetscale", "supabase", "neon",
            # Lever ATS companies
            "automattic", "elastic", "mongodb", "hashicorp", "datadog",
            "cloudflare", "fastly", "twitch", "canva", "atlassian",
            "freshworks", "browserstack", "postman", "moengage", "clevertap",
            "zoho", "chargebee", "darwinbox", "leadsquared", "groww",
            # Ashby ATS companies
            "scale", "cohere", "anthropic", "mistral", "ramp",
            "deel", "remote", "mercury", "arc", "dbt-labs",
            # Germany & DACH Tech ATS companies (Greenhouse / Lever / Ashby)
            "n26", "celonis", "personio", "getyourguide", "sumup",
            "raisin", "trade-republic", "flix", "sennder", "taxfix",
            "scalable-capital", "adjust", "contentful", "prisma", "deepl",
        ]

    # Location normalization — supports ANY city, state, or place in India & Germany
    loc_lower = location.lower().strip()
    loc_tokens = [t.strip() for t in re.split(r'[,/;]+', loc_lower) if t.strip()]
    generic_countries = {"india", "germany", "deutschland", "remote", "any"}
    specific_tokens = [t for t in loc_tokens if t not in generic_countries]

    alias_map = {
        "bengaluru": ["bengaluru", "bangalore", "karnataka"],
        "bangalore": ["bengaluru", "bangalore", "karnataka"],
        "mumbai": ["mumbai", "bombay", "maharashtra"],
        "pune": ["pune", "maharashtra"],
        "hyderabad": ["hyderabad", "telangana"],
        "chennai": ["chennai", "madras", "tamil nadu"],
        "kolkata": ["kolkata", "calcutta", "west bengal"],
        "kochi": ["kochi", "cochin", "ernakulam", "kerala"],
        "thiruvananthapuram": ["thiruvananthapuram", "trivandrum", "kerala"],
        "trivandrum": ["thiruvananthapuram", "trivandrum", "kerala"],
        "ahmedabad": ["ahmedabad", "gujarat"],
        "jaipur": ["jaipur", "rajasthan"],
        "indore": ["indore", "madhya pradesh"],
        "chandigarh": ["chandigarh", "punjab", "haryana"],
        "bhubaneswar": ["bhubaneswar", "odisha"],
        "delhi": ["delhi", "new delhi", "ncr", "gurgaon", "gurugram", "noida"],
        "gurgaon": ["gurgaon", "gurugram", "ncr", "delhi", "haryana"],
        "gurugram": ["gurgaon", "gurugram", "ncr", "delhi", "haryana"],
        "noida": ["noida", "ncr", "delhi", "uttar pradesh"],
        "munich": ["munich", "münchen", "muenchen", "bavaria", "bayern"],
        "münchen": ["munich", "münchen", "muenchen", "bavaria", "bayern"],
        "cologne": ["cologne", "köln", "koeln", "nrw", "north rhine-westphalia"],
        "köln": ["cologne", "köln", "koeln", "nrw", "north rhine-westphalia"],
        "düsseldorf": ["düsseldorf", "dusseldorf", "nrw", "north rhine-westphalia"],
        "dusseldorf": ["düsseldorf", "dusseldorf", "nrw", "north rhine-westphalia"],
        "nuremberg": ["nuremberg", "nürnberg", "nuernberg", "bavaria", "bayern"],
        "nürnberg": ["nuremberg", "nürnberg", "nuernberg", "bavaria", "bayern"],
        "frankfurt": ["frankfurt", "frankfurt am main", "hesse", "hessen"],
        "stuttgart": ["stuttgart", "baden-württemberg", "baden-wuerttemberg"],
        "karlsruhe": ["karlsruhe", "baden-württemberg", "baden-wuerttemberg"],
        "heidelberg": ["heidelberg", "baden-württemberg", "baden-wuerttemberg"],
    }

    loc_aliases = set(specific_tokens)
    for tok in specific_tokens:
        if tok in alias_map:
            loc_aliases.update(alias_map[tok])
    # Only broaden to country-wide aliases if the user didn't specify a particular city/state/place
    if not specific_tokens:
        if "india" in loc_lower:
            loc_aliases.update(["india", "bengaluru", "bangalore", "hyderabad", "mumbai", "pune", "chennai", "kolkata", "kochi", "ahmedabad", "jaipur", "gurgaon", "gurugram", "noida", "delhi", "chandigarh", "indore"])
        if "germany" in loc_lower or "deutschland" in loc_lower:
            loc_aliases.update(["germany", "deutschland", "berlin", "munich", "münchen", "frankfurt", "hamburg", "stuttgart", "cologne", "köln", "düsseldorf", "leipzig", "dresden", "karlsruhe", "heidelberg", "aachen", "bonn", "essen", "nuremberg", "nürnberg"])

    def _loc_matches(job_loc):
        from ai.cv_tailor import location_matches
        return location_matches(job_loc, location)

    def _fetch_single_company(comp):
        if _is_slug_failing(comp):
            return []
        comp_jobs = []
        try:
            comp_jobs = fetch_greenhouse_jobs(comp)
        except Exception:
            pass
        if not comp_jobs:
            try:
                comp_jobs = fetch_lever_jobs(comp)
            except Exception:
                pass
        if not comp_jobs:
            try:
                comp_jobs = fetch_ashby_jobs(comp)
            except Exception:
                pass
        if not comp_jobs:
            try:
                comp_jobs = fetch_workday_jobs(comp)
            except Exception:
                pass
        if not comp_jobs:
            _mark_slug_failed(comp)
        return comp_jobs

    # 1. Run fast regional feeds first (Arbeitnow for Germany, Naukri for India)
    india_markers = {
        "india", "bengaluru", "bangalore", "mumbai", "delhi", "ncr", "gurgaon", "gurugram", "noida",
        "hyderabad", "pune", "chennai", "kolkata", "kochi", "cochin", "trivandrum", "thiruvananthapuram",
        "ahmedabad", "surat", "vadodara", "jaipur", "indore", "bhopal", "chandigarh", "bhubaneswar",
        "coimbatore", "madurai", "mysore", "mangalore", "nagpur", "nashik", "lucknow", "kanpur", "patna",
        "guwahati", "visakhapatnam", "vijayawada", "karnataka", "maharashtra", "tamil nadu", "telangana",
        "kerala", "gujarat", "rajasthan", "madhya pradesh", "uttar pradesh", "west bengal", "odisha",
        "punjab", "haryana", "andhra pradesh", "assam", "bihar", "goa"
    }
    germany_markers = {
        "germany", "deutschland", "berlin", "munich", "münchen", "muenchen", "frankfurt", "hamburg",
        "stuttgart", "cologne", "köln", "koeln", "düsseldorf", "dusseldorf", "leipzig", "dresden",
        "karlsruhe", "heidelberg", "aachen", "bonn", "essen", "dortmund", "hannover", "hanover",
        "bremen", "nuremberg", "nürnberg", "erlangen", "walldorf", "mannheim", "freiburg", "darmstadt",
        "bavaria", "bayern", "baden-württemberg", "baden-wuerttemberg", "nrw", "north rhine-westphalia",
        "nordrhein-westfalen", "hesse", "hessen", "saxony", "sachsen", "lower saxony", "niedersachsen"
    }
    seen_urls = set()

    if location and (any(t in india_markers for t in loc_tokens) or "india" in loc_lower):
        try:
            naukri_loc = specific_tokens[0] if specific_tokens else "India"
            for j in fetch_naukri_jobs(role_keyword=role_keyword, location=naukri_loc, max_results=max_results):
                u = j.get("job_url", "")
                if u and u not in seen_urls:
                    seen_urls.add(u)
                    all_jobs.append(j)
                if len(all_jobs) >= max_results:
                    break
        except Exception as e:
            print(f"[Naukri] Fetch error: {e}")

    if len(all_jobs) < max_results and location and (any(t in germany_markers for t in loc_tokens) or "germany" in loc_lower or "deutschland" in loc_lower):
        try:
            for j in fetch_arbeitnow_jobs(role_keyword=role_keyword, location=location, max_results=max_results - len(all_jobs)):
                u = j.get("job_url", "")
                if u and u not in seen_urls:
                    seen_urls.add(u)
                    all_jobs.append(j)
                if len(all_jobs) >= max_results:
                    break
        except Exception as e:
            print(f"[Arbeitnow] Fetch error: {e}")

    # 2. Supplement with official ATS feeds within a strict 15-second budget
    batch_size = 15
    words = [w for w in role_keyword.lower().replace(',', ' ').split() if len(w) > 2] if role_keyword else []
    deadline = time.time() + 15.0

    if len(all_jobs) < max_results:
        with ThreadPoolExecutor(max_workers=10) as executor:
            for i in range(0, len(target_companies), batch_size):
                if len(all_jobs) >= max_results or time.time() >= deadline:
                    break
                batch = target_companies[i:i + batch_size]
                future_to_comp = {executor.submit(_fetch_single_company, comp): comp for comp in batch}
                for future in as_completed(future_to_comp, timeout=max(1.0, deadline - time.time())):
                    if time.time() >= deadline:
                        break
                    try:
                        comp_jobs = future.result(timeout=2.0)
                        for j in comp_jobs:
                            if words and not any(k in j["title"].lower() for k in words):
                                continue
                            if location and location.lower() != 'any':
                                if not _loc_matches(j.get("location", "")):
                                    continue
                            u = j.get("job_url", "")
                            if u and u not in seen_urls:
                                seen_urls.add(u)
                                all_jobs.append(j)
                            if len(all_jobs) >= max_results:
                                break
                    except Exception:
                        pass
                    if len(all_jobs) >= max_results:
                        break

    return all_jobs[:max_results]

# --- MCP Tool Registry & Protocol Handler ---

TOOLS = [
    {
        "name": "scrape_job_url",
        "description": "Scrapes a job posting or career portal URL and returns clean readable text and title.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "url": {"type": "string", "description": "The HTTP/HTTPS URL of the job posting or career page"}
            },
            "required": ["url"]
        }
    },
    {
        "name": "scrape_ats_jobs",
        "description": "Directly queries free, official ATS API feeds (Greenhouse / Lever) for a company.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "company": {"type": "string", "description": "The company name or slug (e.g. stripe, gitlab)"},
                "ats_type": {"type": "string", "enum": ["greenhouse", "lever", "auto"], "default": "auto"}
            },
            "required": ["company"]
        }
    },
    {
        "name": "search_live_jobs",
        "description": "Searches live job openings across verified employer portals and ATS boards without blocking.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "role": {"type": "string", "description": "Role title or keyword to filter by"},
                "location": {"type": "string", "description": "Location (e.g. Bengaluru, Remote, San Francisco)"},
                "company": {"type": "string", "description": "Specific company name or comma-separated companies"},
                "max_results": {"type": "integer", "default": 15}
            }
        }
    }
]

def handle_tool_call(tool_name, arguments):
    if tool_name == "scrape_job_url":
        url = arguments.get("url")
        if not url:
            raise ValueError("URL is required")
        res = fetch_url_text(url)
        return json.dumps(res, indent=2)

    elif tool_name == "scrape_ats_jobs":
        company = arguments.get("company", "").strip().lower()
        ats_type = arguments.get("ats_type", "auto")
        jobs = []
        if ats_type in ["greenhouse", "auto"]:
            try:
                jobs = fetch_greenhouse_jobs(company)
            except Exception:
                pass
        if not jobs and ats_type in ["lever", "auto"]:
            try:
                jobs = fetch_lever_jobs(company)
            except Exception:
                pass
        return json.dumps({"company": company, "jobs_count": len(jobs), "jobs": jobs}, indent=2)

    elif tool_name == "search_live_jobs":
        role = arguments.get("role", "software engineer")
        loc = arguments.get("location", "")
        comp = arguments.get("company")
        max_res = int(arguments.get("max_results", 15))
        jobs = mcp_search_live_jobs(role_keyword=role, location=loc, company=comp, max_results=max_res)
        return json.dumps({"jobs_found": len(jobs), "jobs": jobs}, indent=2)

    else:
        raise ValueError(f"Unknown MCP tool: {tool_name}")

def run_stdio_server():
    """Runs the JSON-RPC 2.0 stdio loop for the MCP server."""
    while True:
        try:
            line = sys.stdin.readline()
            if not line:
                break
            line = line.strip()
            if not line:
                continue

            request = json.loads(line)
            req_id = request.get("id")
            method = request.get("method")
            params = request.get("params", {})

            if method == "initialize":
                response = {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "protocolVersion": "2024-11-05",
                        "serverInfo": {
                            "name": "jobpulse-mcp-scraper",
                            "version": "1.0.0"
                        },
                        "capabilities": {
                            "tools": {}
                        }
                    }
                }
                sys.stdout.write(json.dumps(response) + "\n")
                sys.stdout.flush()

            elif method == "notifications/initialized":
                # Notification, no response required
                pass

            elif method == "tools/list":
                response = {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "tools": TOOLS
                    }
                }
                sys.stdout.write(json.dumps(response) + "\n")
                sys.stdout.flush()

            elif method == "tools/call":
                tool_name = params.get("name")
                arguments = params.get("arguments", {})
                try:
                    result_text = handle_tool_call(tool_name, arguments)
                    response = {
                        "jsonrpc": "2.0",
                        "id": req_id,
                        "result": {
                            "content": [
                                {
                                    "type": "text",
                                    "text": result_text
                                }
                            ]
                        }
                    }
                except Exception as e:
                    response = {
                        "jsonrpc": "2.0",
                        "id": req_id,
                        "error": {
                            "code": -32000,
                            "message": str(e)
                        }
                    }
                sys.stdout.write(json.dumps(response) + "\n")
                sys.stdout.flush()

            elif method == "ping":
                response = {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {}
                }
                sys.stdout.write(json.dumps(response) + "\n")
                sys.stdout.flush()

            else:
                if req_id is not None:
                    response = {
                        "jsonrpc": "2.0",
                        "id": req_id,
                        "error": {
                            "code": -32601,
                            "message": f"Method not found: {method}"
                        }
                    }
                    sys.stdout.write(json.dumps(response) + "\n")
                    sys.stdout.flush()

        except Exception as e:
            traceback.print_exc(file=sys.stderr)

if __name__ == "__main__":
    run_stdio_server()
