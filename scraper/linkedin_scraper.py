import os
import re
import time
import random
import urllib.parse
import requests
from bs4 import BeautifulSoup
from scraper.company_scraper import find_company_career_site

# Rotating User-Agent pool to reduce fingerprinting
_USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Safari/605.1.15",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0",
]

def _get_random_headers():
    return {
        "User-Agent": random.choice(_USER_AGENTS),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": "https://www.linkedin.com/",
        "DNT": "1",
        "Connection": "keep-alive",
    }

HEADERS = _get_random_headers()

def build_linkedin_session(cookie=None):
    """
    Creates a requests.Session configured with rotating browser headers and optional
    authenticated LinkedIn session cookies (li_at / JSESSIONID).
    """
    session = requests.Session()
    session.headers.update(_get_random_headers())
    
    raw_cookie = cookie or os.environ.get('LINKEDIN_COOKIE') or os.environ.get('LI_AT')
    if raw_cookie:
        clean_cookie = raw_cookie.strip()
        # Handle cases where full cookie string or header was pasted
        if "li_at=" in clean_cookie:
            match = re.search(r'li_at=([^;]+)', clean_cookie)
            if match:
                clean_cookie = match.group(1).strip()
        session.cookies.set("li_at", clean_cookie, domain=".linkedin.com")
        session.cookies.set("JSESSIONID", "ajax:0000000000000000000", domain=".linkedin.com")
        session.headers.update({
            "csrf-token": "ajax:0000000000000000000",
            "x-restli-protocol-version": "2.0.0"
        })
    return session


def _session_get_with_retry(session, url, params=None, timeout=12, max_retries=3):
    """
    Performs a GET with exponential backoff on 429/5xx responses.
    Returns (response, success_bool).
    """
    for attempt in range(max_retries):
        try:
            # Rotate UA on each retry
            session.headers.update({"User-Agent": random.choice(_USER_AGENTS)})
            resp = session.get(url, params=params, timeout=timeout)
            if resp.status_code == 200:
                return resp, True
            elif resp.status_code == 429:
                wait = (2 ** attempt) + random.uniform(0.5, 2.0)
                print(f"[LinkedIn] Rate limited (429). Waiting {wait:.1f}s before retry {attempt+1}/{max_retries}")
                time.sleep(wait)
            elif resp.status_code in (403, 401):
                print(f"[LinkedIn] Auth error {resp.status_code} — session cookie may be expired.")
                return resp, False
            elif resp.status_code >= 500:
                wait = (1.5 ** attempt) + random.uniform(0.3, 1.0)
                time.sleep(wait)
            else:
                return resp, False
        except requests.exceptions.Timeout:
            print(f"[LinkedIn] Timeout on attempt {attempt+1}/{max_retries}")
            time.sleep(1.5 ** attempt)
        except Exception as e:
            print(f"[LinkedIn] Request error: {e}")
            break
    return None, False

def parse_linkedin_search_url(url):
    """
    Parses any LinkedIn search, recommended, collections, or authenticated URL
    and extracts keywords, location, active job ID (currentJobId), and all search filters.
    """
    parsed = urllib.parse.urlparse(url)
    params = urllib.parse.parse_qs(parsed.query)
    
    # 1. Active / currently selected job ID in authenticated view
    current_job_id = params.get('currentJobId', [''])[0]
    if not current_job_id and '/view/' in parsed.path:
        view_match = re.search(r'/view/(?:[^\/]+-)?(\d+)|-(\d+)(?:\?|$)', parsed.path)
        if view_match:
            current_job_id = view_match.group(1) or view_match.group(2)
            
    # 2. Keywords
    keywords = params.get('keywords', [''])[0]
    if not keywords and '/jobs/' in parsed.path:
        slug = parsed.path.split('/jobs/')[-1].replace('-jobs', '').replace('/', ' ')
        if not any(k in slug for k in ['search', 'collections', 'tracker', 'view']):
            keywords = slug.replace('-', ' ')
            
    # 3. Location & GeoID
    location = params.get('location', [''])[0]
    geo_id = params.get('geoId', [''])[0]
    
    # 4. Authenticated & specialized filters
    # Time posted: f_TPR (e.g. r86400, r604800)
    # Work type: f_WT (1=onsite, 2=remote, 3=hybrid)
    # Experience: f_E (1,2,3,4,5,6)
    # Job type: f_JT (F,P,C,T,I)
    # Easy Apply: f_AL (true)
    # Company: f_C
    # Distance: distance
    # Sort: sortBy (DD = date, R = relevance)
    recognized_filters = {}
    for key, val_list in params.items():
        if key in ['f_TPR', 'f_WT', 'f_E', 'f_JT', 'f_AL', 'f_C', 'f_SB2', 'f_PP', 'distance', 'sortBy', 'start']:
            recognized_filters[key] = val_list[0]

    return {
        'keywords': keywords,
        'location': location,
        'geo_id': geo_id,
        'current_job_id': current_job_id,
        'is_authenticated_url': bool(current_job_id or 'f_TPR' in params or 'f_WT' in params or 'origin=JOB_SEARCH_PAGE' in url),
        'filters': recognized_filters,
        'raw_params': {k: v[0] for k, v in params.items()}
    }

def scrape_linkedin_jobs(search_url_or_keywords, location="", max_results=15, find_company_sites=True, cookie=None, experience_range=""):
    """
    Scrapes LinkedIn jobs using either an authenticated/public search URL or keywords + location.
    Optimized for multi-role searches, authenticated filters, and Bengaluru, Karnataka, India.
    """
    extra_params = {}
    extracted_geo_id = None
    initial_job_to_add = None
    
    session = build_linkedin_session(cookie)

    # Handle list of keywords or search URL
    keyword_list = []
    if isinstance(search_url_or_keywords, list):
        keyword_list = [k.strip() for k in search_url_or_keywords if k.strip()]
    elif isinstance(search_url_or_keywords, str):
        kw_str = search_url_or_keywords.strip()
        if kw_str.startswith('http://') or kw_str.startswith('https://'):
            parsed_info = parse_linkedin_search_url(kw_str)
            
            # If authenticated search URL has a currently active/previewed job, scrape it first
            if parsed_info.get('current_job_id'):
                try:
                    job_view_url = f"https://www.linkedin.com/jobs/view/{parsed_info['current_job_id']}"
                    initial_job_to_add = scrape_single_linkedin_job(job_view_url, cookie=cookie)
                except Exception as e:
                    print(f"Notice: Could not pre-fetch currentJobId {parsed_info['current_job_id']}: {e}")

            if parsed_info.get('keywords'):
                keyword_list = [parsed_info['keywords']]
            elif initial_job_to_add and initial_job_to_add.get('title'):
                keyword_list = [initial_job_to_add['title']]
            else:
                keyword_list = [""]

            if parsed_info.get('location') and not location:
                location = parsed_info['location']
                
            if parsed_info.get('geo_id'):
                extracted_geo_id = parsed_info['geo_id']
                
            extra_params = parsed_info.get('filters', {})
        elif ',' in kw_str:
            keyword_list = [k.strip() for k in kw_str.split(',') if k.strip()]
        else:
            keyword_list = [kw_str]

    # Check if this is a single job view URL
    if isinstance(search_url_or_keywords, str) and '/jobs/view/' in search_url_or_keywords:
        single_job = scrape_single_linkedin_job(search_url_or_keywords, cookie=cookie)
        if single_job:
            return [single_job]
        return []

    # Bengaluru & Karnataka location optimization
    loc_clean = location.strip()
    loc_lower = loc_clean.lower()
    geo_id = extracted_geo_id
    
    if not geo_id:
        if "bengaluru" in loc_lower or "bangalore" in loc_lower or "karnataka" in loc_lower:
            loc_clean = "Bengaluru, Karnataka, India"
            geo_id = "105214831"  # LinkedIn's official Bengaluru Metropolitan Area geoId
        elif not loc_clean:
            loc_clean = "Bengaluru, Karnataka, India"
            geo_id = "105214831"

    jobs = []
    seen_urls = set()
    
    # Add initial active job from authenticated URL if found
    if initial_job_to_add:
        jobs.append(initial_job_to_add)
        if initial_job_to_add.get('job_url'):
            seen_urls.add(initial_job_to_add['job_url'])

    # Auto-apply Entry-Level / Internship filter (f_E=1,2) for 0-2 years candidates
    exp_low = (experience_range or "").lower()
    if ("0-2" in exp_low or "0–2" in exp_low or "entry" in exp_low or "junior" in exp_low) and "f_E" not in extra_params:
        extra_params["f_E"] = "1,2"

    # Sort by most recent (DD) by default so latest posted jobs appear first
    if "sortBy" not in extra_params:
        extra_params["sortBy"] = "DD"

    base_api = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search"
    batch_size = 25
    # Compute how many pagination pages we need (each page = 25 results)
    # Maximum supported: LinkedIn allows ~500 results per search query
    max_pages_per_keyword = max(1, (max_results // batch_size) + 2)

    for kw in keyword_list:
        if len(jobs) >= max_results:
            break
        start = 0
        pages_fetched = 0
        
        while len(jobs) < max_results and pages_fetched < max_pages_per_keyword:
            query_params = {"start": start}
            if kw:
                query_params["keywords"] = kw
            if loc_clean:
                query_params["location"] = loc_clean
            if geo_id:
                query_params["geoId"] = geo_id

            # Forward authenticated filters from user URL
            for filter_key in ['f_TPR', 'f_WT', 'f_E', 'f_JT', 'f_AL', 'f_C', 'f_SB2', 'distance', 'sortBy']:
                if filter_key in extra_params:
                    query_params[filter_key] = extra_params[filter_key]
                    
            try:
                resp, success = _session_get_with_retry(session, base_api, params=query_params, timeout=14)
                if not success or not resp or not resp.text.strip():
                    break
                    
                soup = BeautifulSoup(resp.text, 'html.parser')
                cards = soup.find_all(['li', 'div'], class_=re.compile(r'base-card|job-search-card'))
                if not cards:
                    cards = soup.find_all('div', class_='base-card')
                if not cards:
                    break
                
                page_jobs_added = 0
                for card in cards:
                    if len(jobs) >= max_results:
                        break
                        
                    title_elem = card.find(['h3', 'h2'], class_=re.compile(r'base-search-card__title|job-card-list__title'))
                    company_elem = card.find(['h4', 'a'], class_=re.compile(r'base-search-card__subtitle|job-search-card__subtitle'))
                    location_elem = card.find('span', class_=re.compile(r'job-search-card__location'))
                    link_elem = card.find('a', class_=re.compile(r'base-card__full-link|job-search-card__job-link'))
                    date_elem = card.find('time', class_=re.compile(r'job-search-card__listdate'))
                    
                    title = title_elem.get_text(strip=True) if title_elem else ""
                    company = company_elem.get_text(strip=True) if company_elem else ""
                    company_url = company_elem.get('href', '').split('?')[0] if (company_elem and company_elem.name == 'a') else ""
                    loc = location_elem.get_text(strip=True) if location_elem else ""
                    posted_rel = date_elem.get_text(strip=True) if date_elem else ""
                    posted_dt = date_elem.get('datetime', '') if date_elem else ""
                    posted_date = f"{posted_rel} ({posted_dt})" if (posted_rel and posted_dt and posted_dt not in posted_rel) else (posted_rel or posted_dt)

                    if loc_clean:
                        from ai.cv_tailor import location_matches
                        if not location_matches(loc, loc_clean):
                            continue
                    
                    job_url = ""
                    if link_elem and link_elem.get('href'):
                        raw_url = link_elem.get('href')
                        job_url = raw_url.split('?')[0]
                    elif card.find('a'):
                        job_url = card.find('a').get('href', '').split('?')[0]
                        
                    if not title or not company:
                        continue
                        
                    if job_url in seen_urls:
                        continue
                    seen_urls.add(job_url)

                    job_id_match = re.search(r'-(\d+)(?:\?|$)|/view/(\d+)', job_url)
                    job_id = (job_id_match.group(1) or job_id_match.group(2)) if job_id_match else str(start + len(jobs))
                    
                    # Company career site lookup is deferred — only do it if find_company_sites=True
                    # and avoid calling it inside the tight loop for every job (expensive)
                    career_site_info = {}
                    if find_company_sites:
                        career_site_info = find_company_career_site(company)
                        
                    job_obj = {
                        "id": f"li-{job_id}",
                        "title": title,
                        "company": company,
                        "location": loc,
                        "source": "LinkedIn",
                        "job_url": job_url,
                        "company_url": company_url or career_site_info.get("official_site", ""),
                        "career_page_url": career_site_info.get("career_page_url", ""),
                        "ats_provider": career_site_info.get("ats_provider", "Unknown"),
                        "posted_date": posted_date,
                        "description": "",
                        "role_type": "Full-Time",
                        "experience_level": "",
                        "skills": [],
                        "status": "Wishlist"
                    }
                    
                    jobs.append(job_obj)
                    page_jobs_added += 1
                
                # If no new jobs found on this page, stop paginating this keyword
                if page_jobs_added == 0:
                    break
                
                start += batch_size
                pages_fetched += 1
                time.sleep(random.uniform(0.6, 1.4))
            except Exception as e:
                print(f"Error scraping LinkedIn jobs: {e}")
                break

    # Fallback when LinkedIn Guest API returns 429 or 0 results: query DuckDuckGo HTML for live linkedin.com/jobs/view postings
    if not jobs and keyword_list:
        try:
            from scraper.google_scraper import search_jobs_google
            for kw in keyword_list[:2]:
                if len(jobs) >= max_results:
                    break
                ddg_q = f'site:linkedin.com/jobs/view "{kw}" "{loc_clean or "India"}"'
                resp, ok = _session_get_with_retry(
                    session,
                    "https://html.duckduckgo.com/html/",
                    params={"q": ddg_q},
                    timeout=10,
                    max_retries=1,
                )
                if ok and resp and resp.text:
                    dsoup = BeautifulSoup(resp.text, "html.parser")
                    for res_div in dsoup.find_all("div", class_=re.compile(r"result__body|links_main")):
                        if len(jobs) >= max_results:
                            break
                        a_tag = res_div.find("a", class_=re.compile(r"result__a"))
                        if not a_tag:
                            continue
                        href = a_tag.get("href", "")
                        if "uddg=" in href:
                            parsed_h = urllib.parse.parse_qs(urllib.parse.urlparse(href).query)
                            href = parsed_h.get("uddg", [href])[0]
                        if "linkedin.com/jobs/view" not in href:
                            continue
                        clean_url = href.split("?")[0]
                        if clean_url in seen_urls:
                            continue
                        seen_urls.add(clean_url)
                        raw_title = a_tag.get_text(" ", strip=True)
                        # Typical LinkedIn title: "Company hiring Role in Location | LinkedIn"
                        clean_title = re.sub(r'\s*\|\s*LinkedIn.*$', '', raw_title, flags=re.I).strip()
                        comp_name = "LinkedIn Employer"
                        role_title = clean_title
                        m_hiring = re.match(r'^(.+?)\s+hiring\s+(.+?)(?:\s+in\s+(.+))?$', clean_title, flags=re.I)
                        job_loc_found = loc_clean or "India"
                        if m_hiring:
                            comp_name = m_hiring.group(1).strip()
                            role_title = m_hiring.group(2).strip()
                            if m_hiring.group(3):
                                job_loc_found = m_hiring.group(3).strip()
                        if loc_clean:
                            from ai.cv_tailor import location_matches
                            if not location_matches(job_loc_found, loc_clean):
                                continue
                        jid_m = re.search(r'-(\d+)(?:\?|$)|/view/(\d+)', clean_url)
                        jid = (jid_m.group(1) or jid_m.group(2)) if jid_m else str(len(jobs))
                        jobs.append({
                            "id": f"li-{jid}",
                            "title": role_title,
                            "company": comp_name,
                            "location": job_loc_found,
                            "source": "LinkedIn",
                            "job_url": clean_url,
                            "company_url": "",
                            "career_page_url": "",
                            "ats_provider": "LinkedIn",
                            "posted_date": "Recent",
                            "description": res_div.find("a", class_="result__snippet").get_text(" ", strip=True) if res_div.find("a", class_="result__snippet") else "",
                            "role_type": "Full-Time",
                            "experience_level": experience_range or "",
                            "skills": [],
                            "status": "Wishlist",
                        })
        except Exception as ddg_err:
            print(f"[LinkedIn] Fallback search notice: {ddg_err}")

    return jobs[:max_results]

def scrape_single_linkedin_job(job_url, cookie=None):
    """
    Fetches full job description and criteria from a single LinkedIn job link.
    Supports authenticated sessions and guest endpoints.
    """
    try:
        session = build_linkedin_session(cookie)
        job_id_match = re.search(r'/view/(?:[^\/]+-)?(\d+)|-(\d+)(?:\?|$)', job_url)
        job_id = (job_id_match.group(1) or job_id_match.group(2)) if job_id_match else ""
        
        detail_url = f"https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{job_id}" if job_id else job_url
        
        resp = session.get(detail_url, timeout=12)
        if resp.status_code != 200:
            # Fallback directly to job_url with session
            resp = session.get(job_url, timeout=12)
            
        if resp.status_code != 200:
            return None
            
        soup = BeautifulSoup(resp.text, 'html.parser')
        
        title_elem = soup.find(['h1', 'h2'], class_=re.compile(r'top-card-layout__title|topcard__title'))
        company_elem = soup.find(['a', 'span'], class_=re.compile(r'topcard__org-name-link|top-card-layout__first-subline'))
        location_elem = soup.find('span', class_=re.compile(r'topcard__flavor--bullet|top-card-layout__second-subline'))
        desc_elem = soup.find('div', class_=re.compile(r'show-more-less-html__markup|description__text'))
        
        title = title_elem.get_text(strip=True) if title_elem else "Software Role"
        company = company_elem.get_text(strip=True) if company_elem else "Hiring Company"
        loc = location_elem.get_text(strip=True) if location_elem else ""
        description = desc_elem.get_text(separator="\n", strip=True) if desc_elem else ""
        
        career_site_info = find_company_career_site(company)
        
        return {
            "id": f"li-{job_id}" if job_id else "li-direct",
            "title": title,
            "company": company,
            "location": loc,
            "source": "LinkedIn",
            "job_url": job_url,
            "company_url": career_site_info.get("official_site", ""),
            "career_page_url": career_site_info.get("career_page_url", ""),
            "ats_provider": career_site_info.get("ats_provider", "Unknown"),
            "description": description,
            "skills": [],
            "status": "Wishlist"
        }
    except Exception as e:
        print(f"Error scraping single LinkedIn job: {e}")
        return None
