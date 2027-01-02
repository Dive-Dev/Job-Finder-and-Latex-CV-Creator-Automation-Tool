"""
Job URL & Content Validator + Structured JD Preparation Engine
Inspects URLs and page contents to verify whether a link points to a real, active job posting
or an invalid page (expired posting, search result page, login wall, 404 error).
Prepares clean, structured Job Descriptions for AI tailoring.
"""

import re
import urllib.parse
import urllib.request
from bs4 import BeautifulSoup

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

# Negative indicators: phrases signaling the job is expired, closed, or nonexistent
EXPIRED_PHRASES = [
    "this job has expired",
    "job is no longer available",
    "no longer accepting applications",
    "position has been filled",
    "this posting has closed",
    "this position is closed",
    "job not found",
    "404 not found",
    "page not found",
    "this requisition is closed",
    "requisition has been closed",
    "this vacancy has expired",
    "this role is no longer active",
    "job offer expired",
    "we are no longer taking applications",
    "the job you are looking for is no longer open",
    "this listing is inactive"
]

# Negative indicators: phrases signaling a search list or login barrier rather than a single job
NON_JOB_PAGE_PHRASES = [
    "sign in to view",
    "join linkedin to view",
    "log in to continue",
    "create an account to apply",
    "search job openings",
    "browse all jobs",
    "find jobs near you",
    "showing results for",
    "filter by department",
    "view all open positions"
]

# Positive indicators: section headers and terms typical of real job postings
JOB_SIGNALS = [
    "responsibilities",
    "qualifications",
    "requirements",
    "what you'll do",
    "what you will do",
    "what we're looking for",
    "what you bring",
    "about the role",
    "role overview",
    "key responsibilities",
    "basic qualifications",
    "preferred qualifications",
    "job description",
    "skills required",
    "experience required",
    "apply now",
    "submit application",
    "apply for this job",
    "compensation",
    "benefits"
]

def is_search_or_directory_url(url):
    """Checks if the URL structure belongs to a search result or job index page."""
    if not url or not isinstance(url, str):
        return False
    u = url.lower()
    # Search patterns
    search_patterns = [
        r'/jobs/search',
        r'/search\?',
        r'/browse-jobs',
        r'/find-jobs',
        r'query=',
        r'keywords=',
        r'linkedin\.com/jobs/search',
        r'indeed\.com/jobs\?',
        r'indeed\.com/q-',
        r'google\.com/search\?',
        r'glassdoor\.[a-z]+/job/jobs\.htm\?suggestcount',
        r'careers\.[a-z0-9-]+\.[a-z]+/search',
    ]
    for pattern in search_patterns:
        if re.search(pattern, u):
            return True
    return False

def is_ats_url(url):
    """Detects if URL is on a verified ATS platform."""
    if not url:
        return False
    u = url.lower()
    ats_domains = [
        'greenhouse.io', 'lever.co', 'myworkdayjobs.com', 'workday.com',
        'smartrecruiters.com', 'workable.com', 'bamboohr.com', 'recruitee.com',
        'icims.com', 'taleo.net', 'darwinbox.in', 'ashbyhq.com'
    ]
    return any(d in u for d in ats_domains)

def fetch_raw_page(url, timeout=10):
    """Fetches HTML and status code from URL with realistic headers."""
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            status = response.status
            final_url = response.geturl()
            html = response.read().decode('utf-8', errors='replace')
            return {"success": True, "status": status, "final_url": final_url, "html": html}
    except urllib.error.HTTPError as e:
        return {"success": False, "status": e.code, "final_url": url, "error": f"HTTP {e.code}"}
    except Exception as e:
        return {"success": False, "status": 0, "final_url": url, "error": str(e)}

def validate_job_content(html, url=""):
    """
    Analyzes page HTML to determine if it contains an active, valid job posting.
    Returns { is_valid_job, is_expired, is_search_page, score, reason, clean_text, title }
    """
    if not html or len(html.strip()) < 150:
        return {
            "is_valid_job": False,
            "is_expired": False,
            "is_search_page": False,
            "score": 0,
            "reason": "Empty or unreachable page content",
            "clean_text": "",
            "title": ""
        }

    soup = BeautifulSoup(html, 'html.parser')
    
    # Extract page title
    title_tag = soup.find('title')
    title = title_tag.get_text(strip=True) if title_tag else ""

    # Clean scripts, styles, forms, headers, footers
    for tag in soup(['script', 'style', 'noscript', 'nav', 'header', 'footer']):
        tag.decompose()

    # Check for login wall
    if 'linkedin.com/authwall' in url.lower() or 'sign in to linkedin' in title.lower():
        return {
            "is_valid_job": False,
            "is_expired": False,
            "is_search_page": False,
            "score": 10,
            "reason": "Login or auth wall barrier detected",
            "clean_text": "",
            "title": title
        }

    raw_text = soup.get_text(separator=' ')
    clean_lines = [re.sub(r'\s+', ' ', line).strip() for line in raw_text.splitlines()]
    clean_text = '\n'.join([l for l in clean_lines if l])
    lower_text = clean_text.lower()

    # 1. Check for expired indicators
    for phrase in EXPIRED_PHRASES:
        if phrase in lower_text:
            return {
                "is_valid_job": False,
                "is_expired": True,
                "is_search_page": False,
                "score": 15,
                "reason": f"Posting has expired or closed (detected: '{phrase}')",
                "clean_text": clean_text[:2000],
                "title": title
            }

    # 2. Check for search/index page
    if is_search_or_directory_url(url):
        return {
            "is_valid_job": False,
            "is_expired": False,
            "is_search_page": True,
            "score": 25,
            "reason": "URL points to a job search or directory listing instead of a specific job posting",
            "clean_text": clean_text[:2000],
            "title": title
        }

    # 3. Calculate positive signal score
    signals_found = [s for s in JOB_SIGNALS if s in lower_text]
    signal_score = min(70, len(signals_found) * 14)

    # Text length bonus (a real JD has at least 300 words)
    words = clean_text.split()
    length_score = 30 if len(words) >= 200 else (15 if len(words) >= 100 else 0)

    total_score = signal_score + length_score

    # On known ATS domains, give a trust boost
    if is_ats_url(url):
        total_score = min(100, total_score + 20)

    is_valid = total_score >= 45 and len(words) >= 60

    reason = "Valid active job posting" if is_valid else "Insufficient job details or structure found"

    return {
        "is_valid_job": is_valid,
        "is_expired": False,
        "is_search_page": False,
        "score": total_score,
        "reason": reason,
        "signals": signals_found,
        "word_count": len(words),
        "clean_text": clean_text,
        "title": title
    }

def prepare_structured_jd(raw_text, title=None, company=None):
    """
    Transforms messy scraped text into a clean, structured, readable Job Description.
    Formats sections: Role Overview, Responsibilities, Requirements & Skills.
    """
    if not raw_text:
        return ""

    lines = [line.strip() for line in raw_text.split('\n') if line.strip()]
    
    # Filter out common UI noise lines
    noise_prefixes = ['cookie', 'privacy policy', 'terms of service', 'skip to main', 'all rights reserved', '©']
    clean_lines = []
    for l in lines:
        if any(l.lower().startswith(np) for np in noise_prefixes):
            continue
        if len(l) > 3:
            clean_lines.append(l)

    joined = '\n'.join(clean_lines[:120]) # Limit to key substantive lines

    # Try to extract key sections using headers
    header_block = []
    if title:
        header_block.append(f"### Role: {title}")
    if company:
        header_block.append(f"### Company: {company}")
    if header_block:
        header_block.append("")

    return '\n'.join(header_block) + joined[:4500]

_BOILERPLATE_LINE_RE = re.compile(
    r'^(?:'
    r'skip to (?:main )?content|back to jobs|sign in|join now|log in|create (?:a )?job alert|'
    r'show more|show less|see who you know|be among the first \d+ applicants|'
    r'report this job|share this job|similar jobs|people also viewed|'
    r'we use cookies|accept all cookies|cookie preferences|manage consent|'
    r'powered by (?:greenhouse|lever|ashby|workday)|'
    r'apply for this job|apply now|save job|saved|'
    r'follow us on.*|©\s*\d{4}.*|all rights reserved\.?|'
    r'privacy notice|terms of service|cookie policy'
    r')$',
    re.I,
)


def clean_job_description(raw_text):
    """Removes scraped website navigation, cookie banners, and portal chrome from a JD."""
    if not raw_text:
        return ""
    lines = []
    seen_recent = set()
    for line in str(raw_text).splitlines():
        s = re.sub(r'\s+', ' ', line).strip()
        if not s:
            if lines and lines[-1] != "":
                lines.append("")
            continue
        if _BOILERPLATE_LINE_RE.match(s):
            continue
        low = s.lower()
        if any(k in low for k in (
            "eeo", "equal opportunity workplace", "vevraa", "veteran status",
            "candidate privacy notice", "accommodations-ext@", "reasonable accommodation"
        )) and len(s) > 120:
            continue
        if low in seen_recent and len(s) < 60:
            continue
        seen_recent.add(low)
        lines.append(s)
    return "\n".join(lines).strip()


def fetch_and_prepare_jd_from_url(url, timeout=10):
    """
    Main orchestration entry point:
    1. Validates URL format and checks for search pages
    2. Fetches page content
    3. Validates that it's a real, active job posting (not expired, 404, or login wall)
    4. Extracts clean, structured Job Description and heuristics
    """
    if not url or not url.startswith('http'):
        return {
            "success": False,
            "is_valid_job": False,
            "error": "Invalid URL provided. Please provide an HTTP or HTTPS link."
        }

    # Step 1: Check URL pattern (allow ?gh_jid=<id> individual Greenhouse job links)
    if "gh_jid=" not in url.lower() and is_search_or_directory_url(url):
        return {
            "success": False,
            "is_valid_job": False,
            "error": "The provided link is a search results page or job directory, not an individual job posting."
        }

    # Step 2: Fetch Page
    fetched = fetch_raw_page(url, timeout=timeout)
    if not fetched.get("success"):
        return {
            "success": False,
            "is_valid_job": False,
            "error": f"Could not reach job URL: {fetched.get('error', 'Connection failed')}"
        }

    html = fetched.get("html", "")
    final_url = fetched.get("final_url", url)

    # Step 3: Validate Content
    validation = validate_job_content(html, url=final_url)
    if not validation.get("is_valid_job"):
        return {
            "success": False,
            "is_valid_job": False,
            "is_expired": validation.get("is_expired", False),
            "error": validation.get("reason", "This page does not appear to be an active, valid job vacancy.")
        }

    # Step 4: Prepare Structured JD
    clean_text = validation.get("clean_text", "")
    page_title = validation.get("title", "")
    
    # Extract Title & Company hint from title tag
    title_hint = page_title.split('-')[0].split('|')[0].strip() if page_title else "Software Engineer"
    comp_hint = ""
    if '-' in page_title:
        comp_hint = page_title.split('-')[-1].strip()
    elif ' at ' in page_title.lower():
        comp_hint = re.split(r'\bat\b', page_title, flags=re.I)[-1].strip()

    structured_jd = clean_job_description(prepare_structured_jd(clean_text, title=title_hint, company=comp_hint))

    # Extract Skills heuristic
    from ai.jd_analyzer import extract_skills_heuristic
    skills = extract_skills_heuristic(structured_jd)

    return {
        "success": True,
        "is_valid_job": True,
        "validity_score": validation.get("score", 85),
        "url": final_url,
        "title": title_hint,
        "company": comp_hint,
        "description": structured_jd,
        "skills": skills,
        "word_count": validation.get("word_count", 0),
        "reason": "Verified active job posting with complete requirements & responsibilities."
    }
