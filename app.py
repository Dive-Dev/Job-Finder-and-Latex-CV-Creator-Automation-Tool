import os
import json
import re
from flask import Flask, render_template, request, jsonify, send_file, send_from_directory
from dotenv import load_dotenv

load_dotenv()

from sheets.local_db import (
    save_job, save_jobs_batch, get_all_jobs, get_job_by_id, 
    update_job_status, update_jobs_batch_status, update_job_details, delete_job, delete_jobs_batch, get_stats,
    get_user_profile, save_user_profile, list_user_profiles, parse_raw_resume,
    deduplicate_all_jobs, is_job_present, count_jobs,
    save_contact, get_contacts, update_contact_status, delete_contact
)
from sheets.sheets_client import append_job_to_sheet, sync_all_jobs_to_sheet
from scraper.linkedin_scraper import scrape_linkedin_jobs, scrape_single_linkedin_job
from scraper.google_scraper import search_jobs_google
from scraper.company_scraper import find_company_career_site, find_multiple_company_career_sites, scrape_company_live_openings
from scraper.recruiter_finder import search_company_contacts, predict_company_email_patterns
from scraper.mcp_scraper import mcp_search_jobs, mcp_scrape_posting_details, mcp_scrape_company_openings
from ai.coder_skill import (
    solve_code_challenge, review_code, fix_latex_cv_syntax,
    assess_tech_stack_alignment, generate_tech_interview_questions
)
from ai.job_skill import (
    tailor_star_bullets, deep_jd_analysis, craft_recruiter_pitch,
    generate_interview_prep_pack, evaluate_growth_trajectory
)
from ai.jd_analyzer import analyze_jd
from ai.cv_tailor import calculate_ats_match, tailor_bullet_points, generate_cold_outreach, is_job_eligible_for_profile
from ai.referral_generator import generate_personalized_referral_outreach
from ai.local_llm import get_llm_config, save_llm_config, detect_local_models, query_llm, ensure_ollama_running
from agent.autonomous_agent import get_global_agent
from latex.cv_generator import generate_latex_cv, OUTPUT_DIR
from latex.cover_letter_generator import generate_cover_letter
from scraper.job_validator import fetch_and_prepare_jd_from_url, prepare_structured_jd, validate_job_content
from agent.company_researcher import study_company_like_a_human
from sheets.local_db import (
    save_company_research, get_company_research, list_all_company_research, delete_company_research
)
from scraper.people_intelligence import search_people_apollo_style, detect_domain_email_pattern
from email_engine.mailer import send_referral_email, test_smtp_connection, get_smtp_config
from agent.agent_trainer import run_agent_training_cycle, load_training_profile

app = Flask(__name__, static_folder='static', template_folder='templates')
FRONTEND_DIST_DIR = os.path.join(os.path.dirname(__file__), 'frontend', 'dist')

def ensure_initial_profile():
    profile = get_user_profile()
    if not profile:
        profile_path = os.path.join(os.path.dirname(__file__), 'latex', 'default_profile.json')
        if os.path.exists(profile_path):
            try:
                with open(profile_path, 'r', encoding='utf-8') as f:
                    profile = json.load(f)
                    save_user_profile(profile)
            except Exception as e:
                print(f"Error loading initial profile: {e}")

ensure_initial_profile()

@app.after_request
def add_cors_headers(response):
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With'
    return response

# --- RESILIENCE & RATE-LIMITING MIDDLEWARE ---
import time
from collections import defaultdict

_REQUEST_COUNTS = defaultdict(list)

def _is_rate_limited(ip, endpoint, limit=40, window_sec=60):
    now = time.time()
    key = f"{ip}:{endpoint}"
    _REQUEST_COUNTS[key] = [t for t in _REQUEST_COUNTS[key] if now - t < window_sec]
    if len(_REQUEST_COUNTS[key]) >= limit:
        return True
    _REQUEST_COUNTS[key].append(now)
    return False

@app.before_request
def rate_limit_check():
    # Only rate-limit heavy scraping or agent launch endpoints
    if request.path.startswith('/api/scrape/') or request.path == '/api/agent/run':
        ip = request.headers.get('X-Forwarded-For', request.remote_addr or '127.0.0.1')
        if _is_rate_limited(ip, request.path, limit=50, window_sec=60):
            return jsonify({
                "success": False,
                "error": "Rate limit exceeded. Too many scraper/agent requests. Please wait a moment before trying again."
            }), 429

# --- STRUCTURED GLOBAL ERROR HANDLERS ---
@app.errorhandler(404)
def handle_404(e):
    if request.path.startswith('/api/'):
        return jsonify({"success": False, "error": f"API endpoint not found: {request.path}"}), 404
    if os.path.exists(os.path.join(FRONTEND_DIST_DIR, 'index.html')):
        return send_from_directory(FRONTEND_DIST_DIR, 'index.html')
    return render_template('index.html')

@app.errorhandler(429)
def handle_429(e):
    return jsonify({"success": False, "error": "Too many requests. Please slow down and try again shortly."}), 429

@app.errorhandler(500)
def handle_500(e):
    return jsonify({"success": False, "error": "Internal server error occurred"}), 500

@app.errorhandler(Exception)
def handle_unhandled_exception(e):
    from werkzeug.exceptions import HTTPException
    if isinstance(e, HTTPException):
        return jsonify({"success": False, "error": e.description}), e.code
    return jsonify({"success": False, "error": "Internal server error occurred"}), 500

@app.route('/api/<path:path>', methods=['OPTIONS'])
def options_handler(path):
    return ('', 204)

@app.route('/api/health', methods=['GET'])
@app.route('/health', methods=['GET'])
def api_health():
    db_ok = False
    try:
        from sheets.local_db import get_connection
        conn = get_connection()
        conn.execute("SELECT 1").fetchone()
        conn.close()
        db_ok = True
    except Exception:
        db_ok = False

    models = detect_local_models()
    llm_online = bool(models.get('ollama', {}).get('connected') or models.get('local_openai', {}).get('connected'))
    return jsonify({
        "status": "online" if db_ok else "degraded",
        "app": "JobPulse AI & LaTeX Studio",
        "version": "2.0.0",
        "database": "connected" if db_ok else "error",
        "local_llm": {
            "status": "online" if llm_online else "offline",
            "models": models
        }
    }), (200 if db_ok else 503)

@app.route('/api/local-model/status', methods=['GET'])
def api_local_model_status():
    cfg = get_llm_config()
    models = detect_local_models()
    is_online = bool(models.get('ollama', {}).get('connected') or models.get('local_openai', {}).get('connected'))
    return jsonify({
        "success": True,
        "connected": is_online,
        "available_models": models,
        "config": cfg
    })

FRONTEND_DIST_DIR = os.path.join(os.path.dirname(__file__), 'frontend', 'dist')

@app.route('/')
def index():
    if os.path.exists(os.path.join(FRONTEND_DIST_DIR, 'index.html')):
        return send_from_directory(FRONTEND_DIST_DIR, 'index.html')
    return render_template('index.html')

@app.route('/assets/<path:path>')
def serve_frontend_assets(path):
    assets_dir = os.path.join(FRONTEND_DIST_DIR, 'assets')
    if os.path.exists(assets_dir):
        return send_from_directory(assets_dir, path)
    return ('Not Found', 404)

@app.route('/<path:path>')
def serve_spa_page(path):
    # Allow API calls to pass to 404 handler if not matched
    if path.startswith('api/'):
        return jsonify({"success": False, "error": f"API endpoint not found: /{path}"}), 404
    file_in_dist = os.path.join(FRONTEND_DIST_DIR, path)
    if os.path.exists(file_in_dist) and os.path.isfile(file_in_dist):
        return send_from_directory(FRONTEND_DIST_DIR, path)
    if os.path.exists(os.path.join(FRONTEND_DIST_DIR, 'index.html')):
        return send_from_directory(FRONTEND_DIST_DIR, 'index.html')
    return render_template('index.html')

# --- JOBS API ---

@app.route('/api/jobs', methods=['GET'])
def api_get_jobs():
    status = request.args.get('status')
    search = request.args.get('search')
    growth_level = request.args.get('growth_level')
    min_score = request.args.get('min_score')
    sort_by = request.args.get('sort_by')
    country = request.args.get('country')
    location = request.args.get('location')
    # Pagination params — prevents UI freeze with 1000+ jobs
    page = max(1, int(request.args.get('page', 1)))
    per_page = max(1, min(250, int(request.args.get('per_page', 50))))
    paginate = request.args.get('paginate', 'false').lower() == 'true'

    if paginate:
        total = count_jobs(status=status, search=search, growth_level=growth_level, min_score=min_score, country=country, location=location)
        offset = (page - 1) * per_page
        paged_jobs = get_all_jobs(status=status, search=search, growth_level=growth_level, min_score=min_score, sort_by=sort_by, country=country, location=location, limit=per_page, offset=offset)
        return jsonify({
            "success": True,
            "jobs": paged_jobs,
            "total": total,
            "page": page,
            "per_page": per_page,
            "total_pages": max(1, (total + per_page - 1) // per_page),
            "has_more": offset + len(paged_jobs) < total
        })

    jobs = get_all_jobs(status=status, search=search, growth_level=growth_level, min_score=min_score, sort_by=sort_by, country=country, location=location)
    return jsonify({"success": True, "jobs": jobs, "total": len(jobs)})

@app.route('/api/jobs/deduplicate', methods=['POST'])
def api_deduplicate_jobs():
    result = deduplicate_all_jobs()
    return jsonify(result)

@app.route('/api/jobs', methods=['POST'])
def api_create_job():
    data = request.json or {}
    # If company site not provided, find it automatically
    if data.get('company') and not data.get('career_page_url'):
        c_info = find_company_career_site(data['company'], data.get('company_url', ''))
        data['career_page_url'] = c_info.get('career_page_url', '')
        if not data.get('company_url'):
            data['company_url'] = c_info.get('official_site', '')
            
    job_id = save_job(data)
    job = get_job_by_id(job_id)
    return jsonify({"success": True, "job": job})

@app.route('/api/jobs/<job_id>', methods=['GET'])
def api_get_job(job_id):
    job = get_job_by_id(job_id)
    if not job:
        return jsonify({"success": False, "error": "Job not found"}), 404
    return jsonify({"success": True, "job": job})

@app.route('/api/jobs/<job_id>/status', methods=['PATCH'])
def api_update_status(job_id):
    data = request.json or {}
    new_status = data.get('status', 'Wishlist')
    applied_date = data.get('applied_date')
    update_job_status(job_id, new_status, applied_date)
    return jsonify({"success": True, "status": new_status})

@app.route('/api/jobs/<job_id>', methods=['PUT', 'PATCH'])
def api_update_job(job_id):
    data = request.json or {}
    update_job_details(job_id, data)
    updated = get_job_by_id(job_id)
    return jsonify({"success": True, "job": updated})

@app.route('/api/jobs/<job_id>', methods=['DELETE'])
def api_delete_job(job_id):
    delete_job(job_id)
    return jsonify({"success": True, "message": "Job deleted"})

@app.route('/api/jobs/batch-delete', methods=['POST'])
def api_delete_jobs_batch():
    data = request.json or {}
    job_ids = data.get('job_ids', [])
    if not job_ids:
        return jsonify({"success": False, "error": "No job IDs provided"}), 400
    deleted_count = delete_jobs_batch(job_ids)
    return jsonify({"success": True, "deleted_count": deleted_count, "message": f"Successfully deleted {deleted_count} jobs"})

@app.route('/api/jobs/batch-status', methods=['PATCH'])
def api_update_jobs_batch_status():
    data = request.json or {}
    job_ids = data.get('job_ids', [])
    status = data.get('status')
    if not job_ids or not status:
        return jsonify({"success": False, "error": "job_ids and status required"}), 400
    updated_count = update_jobs_batch_status(job_ids, status)
    return jsonify({"success": True, "updated_count": updated_count, "message": f"Updated {updated_count} jobs to {status}"})


@app.route('/api/stats', methods=['GET'])
def api_get_stats():
    stats = get_stats()
    return jsonify({"success": True, "stats": stats})

# --- SCRAPER APIS & FREE MCP ENGINE ---

@app.route('/api/scrape/mcp', methods=['POST'])
def api_scrape_mcp():
    """
    High-reliability free scraper powered by Model Context Protocol (MCP) + LinkedIn Guest API.
    Fetches real, live tech job postings from verified public ATS boards (Greenhouse, Lever, Naukri) and LinkedIn.
    STRICT DEDUPLICATION & LOCATION/EXPERIENCE FILTERING: Sorted by latest posted first.
    """
    data = request.json or {}
    profile = get_user_profile() or {}
    role = data.get('roles') or data.get('role') or data.get('query') or 'software engineer'
    location = (data.get('locations') or data.get('location') or profile.get('location') or 'Bengaluru, Karnataka, India').strip()
    company = data.get('company', '').strip() or None
    max_results = int(data.get('max_results', 15))
    auto_save = data.get('auto_save', True)
    include_linkedin = data.get('include_linkedin', not bool(company))

    try:
        from ai.cv_tailor import parse_posted_timestamp
        raw_jobs = mcp_search_jobs(
            role_keyword=role,
            location=location,
            company=company,
            max_results=max_results
        )

        # Also pull latest LinkedIn jobs matching the exact location and experience level
        if include_linkedin:
            try:
                li_jobs = scrape_linkedin_jobs(
                    role,
                    location=location,
                    max_results=min(max_results, 20),
                    find_company_sites=False,
                    experience_range=profile.get('experience_years_range', '')
                )
                seen = {j.get('job_url') for j in raw_jobs if j.get('job_url')}
                for lj in li_jobs:
                    if lj.get('job_url') not in seen:
                        seen.add(lj.get('job_url'))
                        raw_jobs.append(lj)
            except Exception as li_err:
                print(f"[MCP+LinkedIn] LinkedIn complement notice: {li_err}")

        # Sort latest posted first
        raw_jobs.sort(key=lambda j: parse_posted_timestamp(j.get('posted_date', '')), reverse=True)

        processed_jobs = []
        new_jobs = []
        duplicates_skipped = 0
        ineligible_skipped = 0

        for job in raw_jobs:
            match = calculate_ats_match(profile, job)
            job['match_score'] = match['score']
            job['growth_score'] = match.get('growth_score', match['score'])
            job['growth_level'] = match.get('growth_level', '')
            job['growth_insights'] = match.get('growth_insights', '')

            eligible, reason = is_job_eligible_for_profile(profile, job, match, target_location=location)
            if not eligible:
                ineligible_skipped += 1
                job['is_eligible'] = False
                job['ineligible_reason'] = reason
                continue

            job['is_eligible'] = True
            already_present, existing = is_job_present(job)
            if already_present:
                duplicates_skipped += 1
                job['is_duplicate'] = True
                job['existing_id'] = existing.get('id') if existing else None
            else:
                job['is_duplicate'] = False
                new_jobs.append(job)

            processed_jobs.append(job)

        saved_ids = []
        if auto_save and new_jobs:
            batch_res = save_jobs_batch(new_jobs, only_new=True)
            saved_ids = batch_res.get('saved_ids', [])

        return jsonify({
            "success": True,
            "jobs": processed_jobs,
            "new_jobs": new_jobs,
            "count": len(processed_jobs),
            "new_count": len(new_jobs),
            "duplicates_skipped": duplicates_skipped,
            "ineligible_skipped": ineligible_skipped,
            "saved": auto_save,
            "engine": "JobPulse Free MCP ATS Engine"
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/scrape/mcp-url', methods=['POST'])
def api_scrape_mcp_url():
    """Extracts clean text and parsed skills from any job posting URL using Free MCP."""
    data = request.json or {}
    url = data.get('url', '').strip()
    if not url:
        return jsonify({"success": False, "error": "URL is required"}), 400
    res = mcp_scrape_posting_details(url)
    return jsonify(res)

@app.route('/api/mcp/tools', methods=['GET'])
def api_mcp_tools():
    """Lists registered Free Model Context Protocol (MCP) servers and tools."""
    return jsonify({
        "success": True,
        "servers": [
            {
                "name": "jobpulse-mcp-scraper",
                "status": "Active (Free)",
                "description": "Zero-cost MCP tool server directly querying official ATS feeds (Greenhouse, Lever) without rate limits or bot blocking.",
                "tools": [
                    {"name": "search_live_jobs", "purpose": "Search verified live job openings across top tech companies."},
                    {"name": "scrape_ats_jobs", "purpose": "Query company career boards directly via public ATS endpoints."},
                    {"name": "scrape_job_url", "purpose": "Extract clean job requirements and structured skills from any URL."}
                ]
            },
            {
                "name": "jobpulse-sqlite",
                "status": "Active (Local)",
                "description": "Direct MCP SQLite connection for jobs.db storage and zero-duplicate integrity."
            }
        ]
    })

@app.route('/api/scrape/linkedin', methods=['POST'])
def api_scrape_linkedin():
    data = request.json or {}
    query_or_url = data.get('query') or data.get('roles') or ''
    if isinstance(query_or_url, str):
        query_or_url = query_or_url.strip()
    location = data.get('location', '').strip() or 'Bengaluru, Karnataka, India'
    max_results = int(data.get('max_results', 20))
    auto_save = data.get('auto_save', True)
    cookie = data.get('cookie') or data.get('li_at') or ''
    find_company_sites = data.get('find_company_sites', True)

    if not query_or_url:
        return jsonify({"success": False, "error": "LinkedIn URL or keywords required"}), 400

    try:
        from scraper.linkedin_scraper import parse_linkedin_search_url
        from ai.cv_tailor import parse_posted_timestamp
        parsed_meta = parse_linkedin_search_url(query_or_url) if (isinstance(query_or_url, str) and query_or_url.startswith('http')) else None
        profile = get_user_profile() or {}

        jobs = scrape_linkedin_jobs(
            query_or_url,
            location=location,
            max_results=max_results,
            find_company_sites=find_company_sites,
            cookie=cookie,
            experience_range=profile.get('experience_years_range', '')
        )
        jobs.sort(key=lambda j: parse_posted_timestamp(j.get('posted_date', '')), reverse=True)

        # Calculate initial match scores & strictly filter duplicates and ineligible roles
        new_jobs = []
        eligible_jobs = []
        duplicates_skipped = 0
        ineligible_skipped = 0

        for job in jobs:
            match = calculate_ats_match(profile, job)
            job['match_score'] = match['score']
            eligible, reason = is_job_eligible_for_profile(profile, job, match, target_location=location)
            if not eligible:
                ineligible_skipped += 1
                job['is_eligible'] = False
                job['ineligible_reason'] = reason
                continue
            job['is_eligible'] = True
            eligible_jobs.append(job)
            already_present, _ = is_job_present(job)
            if already_present:
                duplicates_skipped += 1
                job['is_duplicate'] = True
            else:
                job['is_duplicate'] = False
                new_jobs.append(job)

        if auto_save and new_jobs:
            save_jobs_batch(new_jobs, only_new=True)

        return jsonify({
            "success": True,
            "jobs": eligible_jobs,
            "new_jobs": new_jobs,
            "count": len(eligible_jobs),
            "new_count": len(new_jobs),
            "duplicates_skipped": duplicates_skipped,
            "ineligible_skipped": ineligible_skipped,
            "saved": auto_save,
            "parsed_url": parsed_meta
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/scrape/google', methods=['POST'])
def api_scrape_google():
    data = request.json or {}
    role = data.get('roles') or data.get('role') or ''
    location = data.get('locations') or data.get('location') or 'Bengaluru, Karnataka, India'
    preferences = {
        "experience": data.get('experience', ''),
        "work_type": data.get('work_type', ''),
        "keywords": data.get('keywords', ''),
        "ats_only": data.get('ats_only', True),
    }
    max_results = int(data.get('max_results', 15))
    auto_save = data.get('auto_save', True)

    if not role:
        return jsonify({"success": False, "error": "Role title is required"}), 400

    try:
        results = search_jobs_google(role, location=location, preferences=preferences, max_results=max_results)
        profile = get_user_profile() or {}
        new_jobs = []
        eligible_jobs = []
        duplicates_skipped = 0
        ineligible_skipped = 0

        for job in results:
            match = calculate_ats_match(profile, job)
            job['match_score'] = match['score']
            eligible, reason = is_job_eligible_for_profile(profile, job, match)
            if not eligible:
                ineligible_skipped += 1
                job['is_eligible'] = False
                job['ineligible_reason'] = reason
                continue
            job['is_eligible'] = True
            eligible_jobs.append(job)
            already_present, _ = is_job_present(job)
            if already_present:
                duplicates_skipped += 1
                job['is_duplicate'] = True
            else:
                job['is_duplicate'] = False
                new_jobs.append(job)

        if auto_save and new_jobs:
            save_jobs_batch(new_jobs, only_new=True)

        return jsonify({
            "success": True,
            "jobs": eligible_jobs,
            "new_jobs": new_jobs,
            "count": len(eligible_jobs),
            "new_count": len(new_jobs),
            "duplicates_skipped": duplicates_skipped,
            "ineligible_skipped": ineligible_skipped,
            "saved": auto_save
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/scrape/company', methods=['POST'])
def api_scrape_company():
    data = request.json or {}
    company_input = data.get('company', '').strip()
    role = data.get('role', '').strip() or data.get('keywords', '').strip()
    location = data.get('location', '').strip() or 'Bengaluru, Karnataka, India'
    website = data.get('website', '').strip()
    max_per_company = int(data.get('max_results', 12))
    auto_save = data.get('auto_save', True)

    if not company_input:
        return jsonify({"success": False, "error": "Company name required"}), 400

    try:
        # First try Free MCP ATS opening scraper
        jobs = []
        try:
            jobs = mcp_scrape_company_openings(company_input, role_keywords=role, location=location, max_results=max_per_company)
        except Exception:
            jobs = []

        # If MCP has results, use them, otherwise fallback to company_scraper
        result = {}
        if not jobs:
            result = scrape_company_live_openings(
                companies_input=company_input,
                role_keywords=role,
                location=location,
                max_per_company=max_per_company
            )
            jobs = result.get('jobs', [])

        profile = get_user_profile() or {}
        new_jobs = []
        eligible_jobs = []
        duplicates_skipped = 0
        ineligible_skipped = 0

        for job in jobs:
            match = calculate_ats_match(profile, job)
            job['match_score'] = match['score']
            eligible, reason = is_job_eligible_for_profile(profile, job, match)
            if not eligible:
                ineligible_skipped += 1
                job['is_eligible'] = False
                job['ineligible_reason'] = reason
                continue
            job['is_eligible'] = True
            eligible_jobs.append(job)
            already_present, _ = is_job_present(job)
            if already_present:
                duplicates_skipped += 1
                job['is_duplicate'] = True
            else:
                job['is_duplicate'] = False
                new_jobs.append(job)

        if auto_save and new_jobs:
            save_jobs_batch(new_jobs, only_new=True)

        return jsonify({
            "success": True,
            "jobs": eligible_jobs,
            "new_jobs": new_jobs,
            "count": len(eligible_jobs),
            "new_count": len(new_jobs),
            "duplicates_skipped": duplicates_skipped,
            "ineligible_skipped": ineligible_skipped,
            "companies": result.get('companies', [company_input]),
            "company_info": result.get('company_info', {}),
            "saved": auto_save,
            "mcp_powered": True
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


# --- CONTACTS & REFERRAL APIS ---

@app.route('/api/contacts/search', methods=['POST'])
def api_search_contacts():
    data = request.json or {}
    company = data.get('company', '').strip()
    contact_type = data.get('contact_type', 'all')
    location = data.get('location', '').strip()
    domain = data.get('domain', '').strip()
    max_results = int(data.get('max_results', 12))

    if not company:
        return jsonify({"success": False, "error": "Company name required"}), 400

    contacts = search_company_contacts(company, contact_type=contact_type, location=location, domain=domain, max_results=max_results)
    email_meta = predict_company_email_patterns(company, domain)
    
    return jsonify({
        "success": True,
        "contacts": contacts,
        "count": len(contacts),
        "email_patterns": email_meta
    })

@app.route('/api/contacts', methods=['GET'])
def api_get_saved_contacts():
    company = request.args.get('company')
    contacts = get_contacts(company=company)
    return jsonify({"success": True, "contacts": contacts, "count": len(contacts)})

@app.route('/api/contacts', methods=['POST'])
def api_save_contact():
    data = request.json or {}
    cid = save_contact(data)
    return jsonify({"success": True, "id": cid, "message": "Contact saved to your networking tracker"})

@app.route('/api/contacts/<cid>/status', methods=['PATCH'])
def api_update_contact_status(cid):
    data = request.json or {}
    status = data.get('status', 'Not Contacted')
    notes = data.get('notes')
    update_contact_status(cid, status, notes)
    return jsonify({"success": True, "status": status})

@app.route('/api/contacts/<cid>', methods=['DELETE'])
def api_delete_contact(cid):
    delete_contact(cid)
    return jsonify({"success": True, "message": "Contact removed"})

@app.route('/api/contacts/outreach', methods=['POST'])
def api_generate_contact_outreach():
    data = request.json or {}
    contact_name = data.get('contact_name', '')
    contact_role = data.get('contact_role', 'Recruiter')
    company = data.get('company', '')
    target_role = data.get('target_role', 'Software Engineer')
    outreach_type = data.get('outreach_type', 'referral')
    job_id_or_link = data.get('job_link', '')

    profile = get_user_profile() or {}
    outreach = generate_personalized_referral_outreach(
        contact_name=contact_name,
        contact_role=contact_role,
        company_name=company,
        target_role=target_role,
        candidate_profile=profile,
        outreach_type=outreach_type,
        job_id_or_link=job_id_or_link
    )
    return jsonify({"success": True, "outreach": outreach})

# --- AI & ATS APIS ---

@app.route('/api/ai/analyze-jd', methods=['POST'])
def api_analyze_jd():
    data = request.json or {}
    jd_text = data.get('jd_text', '').strip()
    job_id = data.get('job_id')

    if not jd_text and job_id:
        job = get_job_by_id(job_id)
        if job and job.get('description'):
            jd_text = job['description']

    if not jd_text:
        return jsonify({"success": False, "error": "Please provide job description text or a valid job ID"}), 400

    analysis = analyze_jd(jd_text)
    profile = get_user_profile() or {}
    match = calculate_ats_match(profile, analysis)

    # If job_id exists, update job details
    if job_id:
        update_job_details(job_id, {
            "role_type": analysis.get("role", ""),
            "experience_level": analysis.get("experience_level", ""),
            "skills": analysis.get("skills", []),
            "match_score": match.get("score", 0),
            "description": jd_text
        })

    return jsonify({
        "success": True,
        "analysis": analysis,
        "match": match
    })

@app.route('/api/ai/tailor-cv', methods=['POST'])
def api_tailor_cv():
    data = request.json or {}
    job_data = dict(data.get('job_data') or {})
    jd_url = data.get('jd_url') or data.get('job_url') or job_data.get('url') or job_data.get('job_url')
    job_id = data.get('job_id') or job_data.get('id')

    url_validation = None
    if jd_url and (not job_data.get('description') or len(job_data.get('description', '')) < 100):
        url_res = fetch_and_prepare_jd_from_url(jd_url)
        url_validation = url_res
        if url_res.get('success') and url_res.get('is_valid_job'):
            job_data['description'] = url_res.get('description', '')
            if not job_data.get('title') and url_res.get('title'):
                job_data['title'] = url_res['title']
            if not job_data.get('company') and url_res.get('company'):
                job_data['company'] = url_res['company']
            if url_res.get('skills'):
                job_data['skills'] = url_res['skills']

    # Update job in DB if job_id was given
    if job_id and job_data.get('description'):
        try:
            update_job_details(job_id, {
                "description": job_data['description'],
                "skills": job_data.get('skills', []),
                "title": job_data.get('title', ''),
                "company": job_data.get('company', '')
            })
        except Exception as e:
            app.logger.warning(f"Could not update job {job_id} in DB: {e}")

    profile = get_user_profile() or {}

    tailored_bullets = tailor_bullet_points(profile, job_data)
    outreach = generate_cold_outreach(profile, job_data)
    match = calculate_ats_match(profile, job_data)

    job_data_with_bullets = dict(job_data)
    job_data_with_bullets['tailored_experience'] = tailored_bullets

    output_filename = data.get('output_filename') or data.get('filename')
    latex_result = generate_latex_cv(profile, job_data=job_data_with_bullets, output_filename=output_filename)

    return jsonify({
        "success": True,
        "tailored_experience": tailored_bullets,
        "outreach": outreach,
        "match": match,
        "latex_result": latex_result,
        "url_validation": url_validation,
        "prepared_job": {
            "title": job_data.get('title'),
            "company": job_data.get('company'),
            "description": job_data.get('description'),
            "skills": job_data.get('skills')
        }
    })

# --- CODER SKILL API ---

@app.route('/api/ai/coder-skill', methods=['POST'])
def api_coder_skill():
    """
    Executes specialized coding challenges, code reviews, LaTeX CV syntax repairs,
    tech stack alignment, and engineering interview question generation.
    """
    data = request.json or {}
    action = data.get('action', 'solve_challenge')
    
    try:
        if action == 'solve_challenge':
            challenge = data.get('challenge', '')
            language = data.get('language', 'python')
            res = solve_code_challenge(challenge, language=language)
            return jsonify({"success": True, "result": res})
            
        elif action == 'review_code':
            code = data.get('code', '')
            language = data.get('language', 'python')
            context = data.get('context', '')
            res = review_code(code, language=language, context=context)
            return jsonify({"success": True, "result": res})
            
        elif action == 'fix_latex':
            latex_code = data.get('latex_code', '')
            error_log = data.get('error_log', '')
            res = fix_latex_cv_syntax(latex_code, error_log=error_log)
            return jsonify({"success": True, "result": res})
            
        elif action == 'assess_stack':
            profile = data.get('profile') or get_user_profile() or {}
            required_stack = data.get('required_stack', [])
            res = assess_tech_stack_alignment(profile, required_stack)
            return jsonify({"success": True, "result": res})
            
        elif action == 'tech_questions':
            role_title = data.get('role_title', 'Software Engineer')
            tech_stack = data.get('tech_stack', [])
            seniority = data.get('seniority', 'Mid-Level')
            res = generate_tech_interview_questions(role_title, tech_stack=tech_stack, seniority=seniority)
            return jsonify({"success": True, "result": res})
            
        else:
            return jsonify({"success": False, "error": f"Unknown action '{action}'"}), 400
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


# --- JOB SKILL API ---

@app.route('/api/ai/job-skill', methods=['POST'])
def api_job_skill():
    """
    Executes deep JD breakdown, Google XYZ STAR bullet tailoring, recruiter pitch crafting,
    interview preparation studio packs, and career growth evaluation.
    """
    data = request.json or {}
    action = data.get('action', 'star_bullets')
    
    try:
        if action == 'star_bullets':
            experience = data.get('experience', {})
            target_role = data.get('target_role', 'Software Engineer')
            key_skills = data.get('key_skills', [])
            res = tailor_star_bullets(experience, target_role=target_role, key_skills=key_skills)
            return jsonify({"success": True, "result": res})
            
        elif action == 'deep_jd':
            jd_text = data.get('jd_text', '')
            res = deep_jd_analysis(jd_text)
            return jsonify({"success": True, "result": res})
            
        elif action == 'recruiter_pitch':
            profile = data.get('profile') or get_user_profile() or {}
            job_data = data.get('job_data', {})
            pitch_style = data.get('pitch_style', 'balanced')
            res = craft_recruiter_pitch(profile, job_data=job_data, pitch_style=pitch_style)
            return jsonify({"success": True, "result": res})
            
        elif action == 'prep_pack':
            profile = data.get('profile') or get_user_profile() or {}
            job_data = data.get('job_data', {})
            res = generate_interview_prep_pack(profile, job_data=job_data)
            return jsonify({"success": True, "result": res})
            
        elif action == 'growth_eval':
            job_data = data.get('job_data', {})
            res = evaluate_growth_trajectory(job_data)
            return jsonify({"success": True, "result": res})
            
        else:
            return jsonify({"success": False, "error": f"Unknown action '{action}'"}), 400
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

# --- PROFILE API ---

@app.route('/api/profile', methods=['GET'])
def api_get_profile():
    user_id = request.args.get('user_id', 'default')
    profile = get_user_profile(user_id=user_id)
    all_profiles = list_user_profiles()
    return jsonify({"success": True, "profile": profile, "all_profiles": all_profiles})

@app.route('/api/profile', methods=['POST'])
def api_save_profile():
    data = request.json or {}
    user_id = data.get('user_id', 'default')
    save_user_profile(data, user_id=user_id)
    updated = get_user_profile(user_id=user_id)
    return jsonify({"success": True, "message": "Profile updated successfully", "profile": updated})

@app.route('/api/profile/parse-resume', methods=['POST'])
def api_parse_resume():
    data = request.json or {}
    text = data.get('resume_text', '')
    if not text:
        return jsonify({"success": False, "error": "No resume text provided"}), 400
    parsed = parse_raw_resume(text)
    return jsonify({"success": True, "parsed_profile": parsed})

@app.route('/api/profile/login', methods=['POST'])
def api_profile_login():
    data = request.json or {}
    name = data.get('name', '').strip()
    email = data.get('email', '').strip()
    title = data.get('title', '').strip()
    user_id = email.lower() if email else 'default'
    
    existing = get_user_profile(user_id=user_id)
    if not existing or (name and existing.get('name') != name):
        profile = existing or get_user_profile('default') or {}
        profile = dict(profile)
        if name: profile['name'] = name
        if email: profile['email'] = email
        if title: profile['title'] = title
        save_user_profile(profile, user_id=user_id)
        existing = get_user_profile(user_id=user_id)
        
    return jsonify({"success": True, "user_id": user_id, "profile": existing})

# --- LATEX APIS ---

@app.route('/api/latex/compile', methods=['POST'])
def api_compile_latex():
    data = request.json or {}
    tex_code = data.get('latex_code') or data.get('content') or ''
    filename = data.get('filename') or data.get('output_filename') or 'Resume_CV.pdf'
    if not tex_code:
        return jsonify({"success": False, "error": "No LaTeX code provided"}), 400

    from latex.pdf_compiler import compile_latex_to_pdf
    res = compile_latex_to_pdf(tex_code, filename)
    return jsonify({
        "success": res.get("pdf_compiled", False),
        "result": res
    })

@app.route('/api/latex/generate', methods=['POST'])
def api_generate_latex():
    data = request.json or {}
    profile = data.get('profile') or get_user_profile() or {}
    job_data = dict(data.get('job_data') or {})
    jd_url = data.get('jd_url') or data.get('job_url') or job_data.get('url') or job_data.get('job_url')
    output_filename = data.get('output_filename') or data.get('filename')

    url_validation = None
    if jd_url and (not job_data.get('description') or len(job_data.get('description', '')) < 100):
        url_res = fetch_and_prepare_jd_from_url(jd_url)
        url_validation = url_res
        if url_res.get('success') and url_res.get('is_valid_job'):
            job_data['description'] = url_res.get('description', '')
            if not job_data.get('title') and url_res.get('title'):
                job_data['title'] = url_res['title']
            if not job_data.get('company') and url_res.get('company'):
                job_data['company'] = url_res['company']
            if url_res.get('skills'):
                job_data['skills'] = url_res['skills']

    result = generate_latex_cv(profile, job_data=job_data, output_filename=output_filename)
    return jsonify({"success": True, "result": result, "url_validation": url_validation})

@app.route('/api/latex/download/<filename>')
def api_download_file(filename):
    safe_filename = os.path.basename(filename)
    file_path = os.path.join(OUTPUT_DIR, safe_filename)
    if os.path.exists(file_path):
        mimetype = 'application/pdf' if safe_filename.endswith('.pdf') else None
        return send_file(file_path, as_attachment=True, mimetype=mimetype)
    return jsonify({"success": False, "error": "File not found"}), 404

@app.route('/api/latex/view/<filename>')
def api_view_latex_file(filename):
    safe_filename = os.path.basename(filename)
    file_path = os.path.join(OUTPUT_DIR, safe_filename)
    if not os.path.exists(file_path):
        latex_path = os.path.join(os.path.dirname(__file__), 'latex', safe_filename)
        if os.path.exists(latex_path):
            file_path = latex_path
    if os.path.exists(file_path):
        if safe_filename.endswith('.pdf'):
            return send_file(file_path, mimetype='application/pdf')
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                content = f.read()
            return jsonify({"success": True, "content": content, "filename": safe_filename})
        except Exception as e:
            return jsonify({"success": False, "error": str(e)}), 500
    return jsonify({"success": False, "error": "File not found"}), 404

# --- COVER LETTER APIS ---

@app.route('/api/cover-letter/generate', methods=['POST'])
def api_generate_cover_letter():
    data = request.json or {}
    job_id = data.get('job_id')
    job_data = dict(data.get('job_data') or {})
    if not job_data and job_id:
        job_data = dict(get_job_by_id(job_id) or {})

    jd_url = data.get('jd_url') or data.get('job_url') or job_data.get('url') or job_data.get('job_url')
    url_validation = None
    if jd_url and (not job_data.get('description') or len(job_data.get('description', '')) < 100):
        url_res = fetch_and_prepare_jd_from_url(jd_url)
        url_validation = url_res
        if url_res.get('success') and url_res.get('is_valid_job'):
            job_data['description'] = url_res.get('description', '')
            if not job_data.get('title') and url_res.get('title'):
                job_data['title'] = url_res['title']
            if not job_data.get('company') and url_res.get('company'):
                job_data['company'] = url_res['company']
            if url_res.get('skills'):
                job_data['skills'] = url_res['skills']

    recipient_info = data.get('recipient_info')
    paragraphs = data.get('paragraphs')
    profile = data.get('profile') or get_user_profile() or {}
    output_filename = data.get('output_filename')

    result = generate_cover_letter(profile, job_data=job_data, recipient_info=recipient_info, paragraphs=paragraphs, output_filename=output_filename)
    return jsonify({"success": True, "result": result, "url_validation": url_validation})


@app.route('/api/jobs/<job_id>/documents', methods=['GET'])
def api_get_job_documents(job_id):
    """Returns generated Resume and Cover Letter filenames and preview URLs for a specific job."""
    from browser_agent.approval_manager import get_snapshot
    job = get_job_by_id(job_id)
    if not job:
        return jsonify({"success": False, "error": "Job not found"}), 404

    snap = get_snapshot(job_id) or {}
    company_clean = "".join(c for c in (job.get("company") or "") if c.isalnum()).lower()
    id_clean = "".join(c for c in str(job_id) if c.isalnum() or c in ("-", "_")).lower()

    resume_pdf = ""
    resume_tex = ""
    cover_pdf = ""
    cover_tex = ""

    for cand in (job.get("pdf_filename"), snap.get("resume_path")):
        if cand:
            base = os.path.basename(str(cand))
            if base.endswith(".pdf") and os.path.exists(os.path.join(OUTPUT_DIR, base)):
                resume_pdf = base
                break

    if not resume_pdf and os.path.isdir(OUTPUT_DIR):
        for fname in sorted(os.listdir(OUTPUT_DIR), reverse=True):
            low = fname.lower()
            if low.endswith(".pdf") and low.startswith("resume_") and (
                (id_clean and id_clean in low) or (company_clean and len(company_clean) >= 3 and company_clean in low)
            ):
                resume_pdf = fname
                break

    # Auto-generate tailored PDF if none exists yet for this tracked job
    if not resume_pdf:
        try:
            from latex.pdf_compiler import render_profile_to_pdf
            profile = get_user_profile() or {}
            safe_comp = "".join(c for c in (job.get("company") or "Resume") if c.isalnum())[:24] or "Resume"
            safe_id = "".join(c for c in str(job_id) if c.isalnum() or c in ("-", "_"))[:24]
            gen_name = f"Resume_{safe_comp}_{safe_id}.pdf"
            pdf_res = render_profile_to_pdf(profile, gen_name, job_data=job)
            if pdf_res.get("pdf_compiled") and pdf_res.get("pdf_filename"):
                resume_pdf = pdf_res["pdf_filename"]
                update_job_details(job_id, {"pdf_filename": resume_pdf})
        except Exception as _pdf_err:
            print(f"[Docs] Auto-PDF generation notice for {job_id}: {_pdf_err}")

    if job.get("latex_filename"):
        base = os.path.basename(str(job["latex_filename"]))
        if os.path.exists(os.path.join(OUTPUT_DIR, base)):
            resume_tex = base

    if snap.get("cover_letter_path"):
        base = os.path.basename(str(snap["cover_letter_path"]))
        if os.path.exists(os.path.join(OUTPUT_DIR, base)):
            if base.endswith(".pdf"):
                cover_pdf = base
            else:
                cover_tex = base

    # Scan output/ for company/job_id matching files if not explicitly linked
    try:
        files = sorted(os.listdir(OUTPUT_DIR), key=lambda f: os.path.getmtime(os.path.join(OUTPUT_DIR, f)), reverse=True)
    except Exception:
        files = []

    for fname in files:
        low = fname.lower()
        matches_job = (id_clean and id_clean in low) or (company_clean and len(company_clean) >= 3 and company_clean in low)
        if not matches_job:
            continue
        if low.startswith("resume_"):
            if low.endswith(".pdf") and not resume_pdf:
                resume_pdf = fname
            elif low.endswith(".tex") and not resume_tex:
                resume_tex = fname
        elif low.startswith("coverletter_") or low.startswith("cover_letter_"):
            if low.endswith(".pdf") and not cover_pdf:
                cover_pdf = fname
            elif low.endswith(".tex") and not cover_tex:
                cover_tex = fname

    return jsonify({
        "success": True,
        "job_id": job_id,
        "resume_pdf": resume_pdf,
        "resume_tex": resume_tex,
        "cover_letter_pdf": cover_pdf,
        "cover_letter_tex": cover_tex,
        "resume_view_url": f"/api/pdf/view/{resume_pdf}" if resume_pdf else "",
        "resume_tex_url": f"/api/latex/view/{resume_tex}" if resume_tex else "",
        "cover_letter_view_url": f"/api/cover-letter/view/{cover_pdf}" if cover_pdf else "",
        "cover_letter_tex_url": f"/api/cover-letter/view/{cover_tex}" if cover_tex else "",
    })

@app.route('/api/cover-letter/download/<filename>')
def api_download_cover_letter(filename):
    safe_filename = os.path.basename(filename)
    file_path = os.path.join(OUTPUT_DIR, safe_filename)
    if os.path.exists(file_path):
        mimetype = 'application/pdf' if safe_filename.endswith('.pdf') else None
        return send_file(file_path, as_attachment=True, mimetype=mimetype)
    return jsonify({"success": False, "error": "File not found"}), 404

@app.route('/api/cover-letter/view/<filename>')
def api_view_cover_letter(filename):
    safe_filename = os.path.basename(filename)
    file_path = os.path.join(OUTPUT_DIR, safe_filename)
    if os.path.exists(file_path):
        if safe_filename.endswith('.pdf'):
            return send_file(file_path, mimetype='application/pdf')
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                content = f.read()
            return jsonify({"success": True, "content": content, "filename": safe_filename})
        except Exception as e:
            return jsonify({"success": False, "error": str(e)}), 500
    return jsonify({"success": False, "error": "File not found"}), 404

# --- PDF & JOB VALIDATION APIS ---

@app.route('/api/pdf/download/<filename>')
def api_download_pdf(filename):
    safe_filename = os.path.basename(filename)
    if not safe_filename.endswith('.pdf'):
        safe_filename += '.pdf'
    file_path = os.path.join(OUTPUT_DIR, safe_filename)
    if os.path.exists(file_path):
        return send_file(file_path, as_attachment=True, mimetype='application/pdf')
    return jsonify({"success": False, "error": f"PDF {safe_filename} not found"}), 404

@app.route('/api/pdf/view/<filename>')
def api_view_pdf(filename):
    safe_filename = os.path.basename(filename)
    if not safe_filename.endswith('.pdf'):
        safe_filename += '.pdf'
    file_path = os.path.join(OUTPUT_DIR, safe_filename)
    if os.path.exists(file_path):
        return send_file(file_path, as_attachment=False, download_name=safe_filename, mimetype='application/pdf')
    return jsonify({"success": False, "error": f"PDF {safe_filename} not found"}), 404

@app.route('/api/jobs/validate-url', methods=['POST'])
def api_validate_job_url():
    data = request.json or {}
    url = data.get('url', '').strip()
    if not url:
        return jsonify({"success": False, "is_valid_job": False, "error": "URL parameter is required"}), 400

    result = fetch_and_prepare_jd_from_url(url)
    return jsonify(result)

@app.route('/api/jobs/<job_id>/fetch-jd', methods=['POST'])
def api_fetch_job_jd(job_id):
    """Fetches and persists the full real Job Description from the job's URL when missing or placeholder."""
    job = get_job_by_id(job_id)
    if not job:
        return jsonify({"success": False, "error": "Job not found"}), 404
    job_url = (job.get("job_url") or job.get("career_page_url") or "").strip()
    if not job_url:
        return jsonify({"success": False, "error": "No job URL available"}), 400

    from scraper.job_validator import clean_job_description
    res = fetch_and_prepare_jd_from_url(job_url)
    desc = clean_job_description((res.get("description") or "").strip())
    if res.get("success") and len(desc) > 80:
        updates = {"description": desc[:10000]}
        if res.get("skills"):
            updates["skills"] = res["skills"]
        profile = get_user_profile() or {}
        merged = dict(job, **updates)
        match = calculate_ats_match(profile, merged)
        updates["match_score"] = match.get("score", job.get("match_score", 75))
        # Regenerate tailored PDF based on the newly retrieved JD
        try:
            from latex.pdf_compiler import render_profile_to_pdf
            safe_comp = "".join(c for c in (job.get("company") or "Resume") if c.isalnum())[:24] or "Resume"
            safe_id = "".join(c for c in str(job_id) if c.isalnum() or c in ("-", "_"))[:24]
            pdf_res = render_profile_to_pdf(profile, f"Resume_{safe_comp}_{safe_id}.pdf", job_data=merged)
            if pdf_res.get("pdf_compiled") and pdf_res.get("pdf_filename"):
                updates["pdf_filename"] = pdf_res["pdf_filename"]
        except Exception:
            pass
        update_job_details(job_id, updates)
        return jsonify({"success": True, "description": updates["description"], "skills": updates.get("skills", job.get("skills")), "match_score": updates["match_score"]})
    return jsonify({"success": False, "error": res.get("error") or "Could not extract detailed JD from URL"}), 200


@app.route('/api/jobs/prepare-jd', methods=['POST'])
def api_prepare_jd():
    data = request.json or {}
    url = data.get('url', '').strip()
    text = data.get('text', '').strip()
    title = data.get('title', '')
    company = data.get('company', '')

    if url:
        result = fetch_and_prepare_jd_from_url(url)
        return jsonify(result)
    elif text:
        structured = prepare_structured_jd(text, title=title, company=company)
        from ai.jd_analyzer import extract_skills_heuristic
        skills = extract_skills_heuristic(structured)
        return jsonify({
            "success": True,
            "is_valid_job": True,
            "description": structured,
            "skills": skills,
            "title": title,
            "company": company
        })
    else:
        return jsonify({"success": False, "error": "Either url or text is required"}), 400

# --- SHEETS API ---

@app.route('/api/sheets/sync', methods=['POST'])
def api_sync_sheets():
    jobs = get_all_jobs()
    success, msg = sync_all_jobs_to_sheet(jobs)
    return jsonify({"success": success, "message": msg})

# --- SETTINGS API ---

@app.route('/api/settings', methods=['POST'])
def api_save_settings():
    data = request.json or {}

    # Map of API keys to env var names (never accept raw session cookies via API)
    env_var_map = {
        'gemini_api_key': 'GEMINI_API_KEY',
        'google_sheet_name': 'GOOGLE_SHEET_NAME',
        'smtp_host': 'SMTP_HOST',
        'smtp_port': 'SMTP_PORT',
        'smtp_user': 'SMTP_USER',
        'smtp_password': 'SMTP_PASSWORD',
        'smtp_from_name': 'SMTP_FROM_NAME',
        'openai_api_key': 'OPENAI_API_KEY',
        'anthropic_api_key': 'ANTHROPIC_API_KEY',
    }

    env_path = os.path.join(os.path.dirname(__file__), '.env')
    env_content = ""
    if os.path.exists(env_path):
        with open(env_path, 'r', encoding='utf-8') as f:
            env_content = f.read()

    updated_keys = []
    for field_name, env_var in env_var_map.items():
        value = data.get(field_name)
        if value is None:
            continue
        raw_val = str(value)
        if any(ch in raw_val for ch in ('\r', '\n', '\x00')):
            return jsonify({"success": False, "error": f"Invalid control characters in setting '{field_name}'."}), 400
        value = raw_val.strip()
        os.environ[env_var] = value
        pattern = re.compile(rf'^{re.escape(env_var)}=.*$', re.MULTILINE)
        if pattern.search(env_content):
            env_content = pattern.sub(lambda _m: f'{env_var}={value}', env_content)
        else:
            env_content += f"\n{env_var}={value}\n"
        updated_keys.append(env_var)

    with open(env_path, 'w', encoding='utf-8') as f:
        f.write(env_content)

    return jsonify({
        "success": True,
        "message": "Settings updated successfully",
        "updated_keys": updated_keys
    })


@app.route('/api/scraper/health', methods=['GET'])
def api_scraper_health():
    """Tests each scraper source and returns connectivity status."""
    from scraper.mcp_server import fetch_greenhouse_jobs, fetch_lever_jobs
    import requests as req_lib
    import time

    results = {}

    # Test Greenhouse API
    try:
        start = time.time()
        jobs = fetch_greenhouse_jobs("stripe")
        results["greenhouse"] = {"status": "ok", "latency_ms": int((time.time()-start)*1000), "sample_jobs": len(jobs)}
    except Exception as e:
        results["greenhouse"] = {"status": "error", "error": str(e)}

    # Test Lever API
    try:
        start = time.time()
        jobs = fetch_lever_jobs("automattic")
        results["lever"] = {"status": "ok", "latency_ms": int((time.time()-start)*1000), "sample_jobs": len(jobs)}
    except Exception as e:
        results["lever"] = {"status": "error", "error": str(e)}

    # Test LinkedIn guest API
    try:
        start = time.time()
        r = req_lib.get("https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=python&start=0", timeout=6)
        results["linkedin"] = {"status": "ok" if r.status_code == 200 else "blocked", "http_code": r.status_code, "latency_ms": int((time.time()-start)*1000)}
    except Exception as e:
        results["linkedin"] = {"status": "error", "error": str(e)}

    # Test DuckDuckGo search
    try:
        start = time.time()
        r = req_lib.post("https://html.duckduckgo.com/html/", data={"q": "python developer"}, timeout=6)
        results["duckduckgo"] = {"status": "ok" if r.status_code == 200 else "blocked", "http_code": r.status_code, "latency_ms": int((time.time()-start)*1000)}
    except Exception as e:
        results["duckduckgo"] = {"status": "error", "error": str(e)}

    overall = "healthy" if all(v.get("status") == "ok" for v in results.values()) else "degraded"
    return jsonify({"success": True, "overall": overall, "sources": results})

# --- AUTONOMOUS AGENT & LOCAL MODEL APIS ---

@app.route('/api/agent/config', methods=['GET', 'POST'])
def api_agent_config():
    if request.method == 'POST':
        data = request.json or {}
        saved = save_llm_config(data)
        return jsonify({"success": True, "config": saved})
    else:
        cfg = get_llm_config()
        detection = detect_local_models()
        return jsonify({"success": True, "config": cfg, "detection": detection})

@app.route('/api/agent/test-local-model', methods=['POST'])
def api_test_local_model():
    data = request.json or {}
    if data:
        save_llm_config(data)
    detection = detect_local_models()
    provider = (data.get("provider") or get_llm_config().get("provider", "ollama")).lower()
    
    # Query test ping
    test_result = query_llm("Respond with 'OK' if you can read this.", timeout=5)
    is_connected = bool(test_result.get("success", False))

    avail_models = []
    if provider == "ollama" and detection.get("ollama", {}).get("connected"):
        avail_models = detection.get("ollama", {}).get("models", [])
        is_connected = True
    elif provider == "local_openai" and detection.get("local_openai", {}).get("connected"):
        avail_models = detection.get("local_openai", {}).get("models", [])
        is_connected = True

    return jsonify({
        "success": True,
        "connected": is_connected,
        "provider": provider,
        "available_models": avail_models,
        "detection": detection,
        "test_query": test_result
    })

@app.route('/api/agent/run', methods=['POST'])
def api_agent_run():
    data = request.json or {}
    agent = get_global_agent()
    result = agent.start_mission(data)
    status_code = 200 if result.get("success") else 409
    return jsonify(result), status_code

@app.route('/api/agent/status', methods=['GET'])
def api_agent_status():
    agent = get_global_agent()
    status = agent.get_status()
    res = dict(status)
    res["success"] = True
    res["status"] = status
    res["agent"] = status
    return jsonify(res)

@app.route('/api/agent/stop', methods=['POST'])
def api_agent_stop():
    agent = get_global_agent()
    agent.stop()
    return jsonify({"success": True, "message": "Stop signal sent to agent."})

# --- COMPANY DEEP RESEARCH (HUMAN CRAWLER) ---

@app.route('/api/company/research', methods=['POST'])
def api_company_research():
    data = request.json or {}
    company = data.get('company', '').strip()
    if not company:
        return jsonify({"success": False, "message": "Company name is required."}), 400
    website = data.get('website', '').strip()
    human_pacing = data.get('human_pacing', True)
    force_refresh = data.get('force_refresh', False)

    result = study_company_like_a_human(
        company_name=company,
        official_url=website,
        human_pacing=human_pacing,
        force_refresh=force_refresh
    )
    return jsonify(result)

@app.route('/api/company/research', methods=['GET'])
def api_list_company_research():
    companies = list_all_company_research()
    return jsonify({"success": True, "companies": companies, "total": len(companies)})

@app.route('/api/company/research/<company>', methods=['GET'])
def api_get_company_research(company):
    dossier = get_company_research(company)
    if not dossier:
        return jsonify({"success": False, "message": f"No dossier found for {company}."}), 404
    return jsonify({"success": True, "dossier": dossier, "company": company})

@app.route('/api/company/research/<company>', methods=['DELETE'])
def api_delete_company_research(company):
    delete_company_research(company)
    return jsonify({"success": True, "message": f"Dossier for {company} deleted."})

# --- PEOPLE INTELLIGENCE (APOLLO.IO / HUNTER.IO / ROCKETREACH STYLE) ---

@app.route('/api/people/search', methods=['POST'])
def api_people_search():
    data = request.json or {}
    company = data.get('company', '').strip()
    if not company:
        return jsonify({"success": False, "message": "Company name is required."}), 400
    dept = data.get('department', 'all')
    seniority = data.get('seniority', 'all')
    location = data.get('location', 'Bengaluru, Karnataka, India')
    limit = int(data.get('limit', 12))

    res = search_people_apollo_style(
        company_name=company,
        department=dept,
        seniority=seniority,
        location=location,
        limit=limit
    )
    return jsonify({"success": True, **res})

@app.route('/api/people/domain-pattern', methods=['GET'])
def api_domain_pattern():
    company = request.args.get('company', '').strip()
    domain = request.args.get('domain', '').strip()
    if not company:
        return jsonify({"success": False, "message": "Company required."}), 400
    res = detect_domain_email_pattern(company, domain)
    return jsonify({"success": True, **res})

# --- REFERRAL EMAIL SENDER ENGINE ---

@app.route('/api/email/send', methods=['POST'])
def api_send_email():
    data = request.json or {}
    recipient = data.get('recipient_email', '').strip()
    subject = data.get('subject', '').strip()
    body = data.get('body', '').strip()
    attachment_name = data.get('attachment_filename', '').strip()

    if not recipient or not subject or not body:
        return jsonify({"success": False, "message": "Recipient, subject, and body are required."}), 400

    attachment_path = None
    if attachment_name:
        safe_name = os.path.basename(attachment_name)
        output_root = os.path.realpath(OUTPUT_DIR)
        candidate_path = os.path.realpath(os.path.join(output_root, safe_name))
        if safe_name != attachment_name or not candidate_path.startswith(output_root + os.sep):
            return jsonify({"success": False, "message": "Invalid attachment filename."}), 400
        if os.path.exists(candidate_path):
            attachment_path = candidate_path

    res = send_referral_email(
        recipient_email=recipient,
        subject=subject,
        body_text=body,
        attachment_path=attachment_path
    )
    return jsonify(res)

@app.route('/api/email/test-smtp', methods=['POST'])
def api_test_smtp():
    data = request.json or {}
    res = test_smtp_connection(data if data else None)
    return jsonify(res)

@app.route('/api/email/config', methods=['GET'])
def api_get_smtp_config():
    cfg = get_smtp_config()
    safe_cfg = {
        "host": cfg["host"],
        "port": cfg["port"],
        "user": cfg["user"],
        "from_name": cfg["from_name"],
        "use_tls": cfg["use_tls"],
        "is_configured": bool(cfg["user"] and cfg["password"])
    }
    return jsonify({"success": True, "config": safe_cfg})

# --- INTERVIEW PREPARATION STUDIO ---

@app.route('/api/interview/prep', methods=['POST'])
def api_interview_prep():
    data = request.json or {}
    job_id = data.get('job_id', '')
    profile = get_user_profile() or {}

    job_data = {}
    if job_id:
        j = get_job_by_id(job_id)
        if j:
            job_data = j
    if not job_data:
        job_data = {
            "title": data.get('role_title', 'Software Engineer'),
            "company": data.get('company', 'Tech Company'),
            "description": data.get('jd_text', '')
        }

    prep_pack = generate_interview_prep_pack(profile, job_data)
    return jsonify({"success": True, "prep_pack": prep_pack})

# --- AGENT AUTO-TRAINING ENGINE (PRE & POST PROCESSING) ---

@app.route('/api/agent/train', methods=['POST'])
def api_agent_train():
    res = run_agent_training_cycle()
    return jsonify(res)

@app.route('/api/agent/train-status', methods=['GET'])
def api_agent_train_status():
    prof = load_training_profile()
    return jsonify({"success": True, "training_profile": prof})

# --- HUMAN APPROVAL SNAPSHOTS, ANALYTICS & DB BACKUP ---

@app.route('/api/approval/prepare/<job_id>', methods=['POST'])
def api_approval_prepare(job_id):
    from browser_agent.application_assistant import prepare_application_for_review
    data = request.json or {}
    res = prepare_application_for_review(
        job_id=job_id,
        form_fields=data.get('form_fields'),
        resume_path=data.get('resume_path', ''),
        cover_letter_path=data.get('cover_letter_path', ''),
        destination_url=data.get('destination_url'),
    )
    return jsonify(res), (200 if res.get('success') else 404)

@app.route('/api/approval/<job_id>', methods=['GET'])
def api_approval_get(job_id):
    from browser_agent.approval_manager import get_snapshot
    snap = get_snapshot(job_id)
    if not snap:
        return jsonify({"success": False, "error": "Snapshot not found."}), 404
    return jsonify({"success": True, "snapshot": snap})

@app.route('/api/approval/approve/<job_id>', methods=['POST'])
def api_approval_approve(job_id):
    from browser_agent.approval_manager import approve_snapshot
    data = request.json or {}
    res = approve_snapshot(job_id, expected_hash=data.get('snapshot_hash'))
    return jsonify(res), (200 if res.get('success') else 409)


@app.route('/api/approval/batch-prepare-approve', methods=['POST'])
def api_approval_batch_prepare_approve():
    """Prepare and optionally approve up to 100 jobs concurrently in one request."""
    from concurrent.futures import ThreadPoolExecutor
    from browser_agent.application_assistant import prepare_application_for_review
    from browser_agent.approval_manager import approve_snapshot

    data = request.json or {}
    job_ids = [str(j).strip() for j in (data.get('job_ids') or []) if str(j).strip()][:100]
    auto_approve = bool(data.get('auto_approve', True))
    if not job_ids:
        return jsonify({"success": False, "error": "Select at least one job."}), 400

    def _process(jid):
        prep = prepare_application_for_review(job_id=jid)
        if not prep.get('success'):
            return (jid, False, False)
        if auto_approve and prep.get('snapshot', {}).get('snapshot_hash'):
            app_res = approve_snapshot(jid, expected_hash=prep['snapshot']['snapshot_hash'])
            return (jid, True, bool(app_res.get('success')))
        return (jid, True, False)

    prepared_count = 0
    approved_ids = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        for jid, is_prep, is_app in pool.map(_process, job_ids):
            if is_prep:
                prepared_count += 1
            if is_app:
                approved_ids.append(jid)

    return jsonify({
        "success": True,
        "prepared_count": prepared_count,
        "approved_ids": approved_ids,
    })

@app.route('/api/approval/confirm-submit/<job_id>', methods=['POST'])
def api_approval_confirm_submit(job_id):
    from browser_agent.approval_manager import confirm_user_submission
    data = request.json or {}
    res = confirm_user_submission(
        job_id,
        proof_text=data.get('proof_text', 'Confirmed by user'),
        verified=bool(data.get('verified', False)),
    )
    return jsonify(res), (200 if res.get('success') else 403)

@app.route('/api/analytics/overview', methods=['GET'])
def api_analytics_overview():
    from sheets.local_db import get_analytics_overview
    return jsonify({"success": True, "analytics": get_analytics_overview()})

@app.route('/api/db/backup', methods=['POST'])
def api_db_backup():
    from sheets.local_db import backup_database
    path = backup_database()
    return jsonify({"success": True, "backup_filename": os.path.basename(path)})

@app.route('/api/agent/runs/latest', methods=['GET'])
def api_agent_runs_latest():
    from sheets.local_db import get_latest_agent_run
    run = get_latest_agent_run(request.args.get('run_type'))
    return jsonify({"success": True, "run": run})

_browser_controller = None
_browser_manager = None
_browser_executor = None

def _get_browser_executor():
    global _browser_executor
    if _browser_executor is None:
        from concurrent.futures import ThreadPoolExecutor
        _browser_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="playwright-worker")
    return _browser_executor

def _get_browser_controller():
    global _browser_controller
    if _browser_controller is None:
        from browser_agent.browser_controller import BrowserController
        _browser_controller = BrowserController()
    return _browser_controller

def _get_browser_manager():
    global _browser_manager
    if _browser_manager is None:
        from browser_agent.browser_manager import BrowserManager
        _browser_manager = BrowserManager(headless=False)
    return _browser_manager

@app.route('/api/browser-agent/status', methods=['GET'])
def api_browser_agent_status():
    from browser_agent.job_search_agent import ALL_ADAPTERS
    ctrl = _get_browser_controller()
    mgr = _get_browser_manager()
    st = dict(ctrl.status)
    st["playwright_installed"] = mgr.is_playwright_available()
    st["paused"] = ctrl.paused
    st["adapters"] = [a.platform_name for a in ALL_ADAPTERS]
    return jsonify({"success": True, "status": st})

@app.route('/api/browser-agent/launch', methods=['POST'])
def api_browser_agent_launch():
    import threading
    data = request.json or {}
    target_url = (data.get('url') or 'https://www.linkedin.com/jobs/').strip()
    ctrl = _get_browser_controller()
    mgr = _get_browser_manager()
    if not mgr.is_playwright_available():
        return jsonify({
            "success": False,
            "error": "Playwright is not installed. Run: pip install playwright && playwright install chromium"
        }), 400

    def _run_browser():
        try:
            with ctrl.lock:
                ctrl.stop_requested = False
                ctrl.paused = False
                ctrl.status["connected"] = True
                ctrl.status["activity"] = f"Opening {target_url}..."
                ctrl.status["query"] = target_url
            page = mgr.new_page()
            try:
                page.bring_to_front()
            except Exception:
                pass
            nav = ctrl.navigate_with_retry(page, target_url)
            with ctrl.lock:
                if nav.get("ok"):
                    ctrl.status["activity"] = f"Viewing {page.url}"
                elif nav.get("gate"):
                    ctrl.status["activity"] = nav["gate"]["action_required"]
        except Exception as exc:
            with ctrl.lock:
                ctrl.status["errors"].append(str(exc))
                ctrl.status["activity"] = f"Error: {exc}"

    _get_browser_executor().submit(_run_browser)
    return jsonify({"success": True, "message": f"Launching visible browser for {target_url}"})

@app.route('/api/browser-agent/pause', methods=['POST'])
def api_browser_agent_pause():
    _get_browser_controller().pause()
    return jsonify({"success": True, "message": "Browser agent paused."})

@app.route('/api/browser-agent/resume', methods=['POST'])
def api_browser_agent_resume():
    _get_browser_controller().resume()
    return jsonify({"success": True, "message": "Browser agent resumed."})

@app.route('/api/browser-agent/stop', methods=['POST'])
def api_browser_agent_stop():
    ctrl = _get_browser_controller()
    ctrl.stop()
    with ctrl.lock:
        ctrl.status["activity"] = "Stopped by user — Manual Control Active"
    return jsonify({"success": True, "message": "Auto-fill stopped. Open browser tabs remain active for manual control or restart."})

@app.route('/api/browser-agent/fill/<job_id>', methods=['POST'])
def api_browser_agent_fill(job_id):
    from browser_agent.approval_manager import verify_approval_before_submit
    from browser_agent.application_assistant import fill_approved_form_on_page
    ok, msg = verify_approval_before_submit(job_id)
    if not ok:
        return jsonify({"success": False, "error": msg}), 403
    ctrl = _get_browser_controller()
    mgr = _get_browser_manager()
    if not mgr.is_playwright_available():
        return jsonify({"success": False, "error": "Playwright is not installed."}), 400

    def _fill():
        from browser_agent.approval_manager import get_snapshot
        with ctrl.lock:
            ctrl.stop_requested = False
            ctrl.paused = False
            ctrl.status["connected"] = True
            ctrl.status["activity"] = "Starting auto-fill..."
        snap = get_snapshot(job_id) or {}
        dest_url = snap.get("destination_url") or ""
        ctx = mgr.start()
        pages = ctx.pages
        non_ui_pages = [
            p for p in pages
            if (p.url or "") and p.url != "about:blank" and "127.0.0.1:5000" not in p.url and "localhost:5000" not in p.url
        ]
        matched_page = None
        if dest_url:
            from urllib.parse import urlparse
            dest_tail = dest_url.split("?")[0].rstrip("/").split("/")[-1].lower()
            dest_host = (urlparse(dest_url).netloc or "").lower().lstrip("www.")
            for p in reversed(non_ui_pages):
                p_url = (p.url or "").lower()
                if dest_tail and dest_tail in p_url:
                    matched_page = p
                    break
            if matched_page is None and dest_host:
                for p in reversed(non_ui_pages):
                    if dest_host in (p.url or "").lower():
                        matched_page = p
                        break
        if matched_page is not None:
            page = matched_page
        else:
            page = mgr.new_page()
            if dest_url:
                try:
                    page.goto(dest_url, wait_until="domcontentloaded", timeout=60000)
                except Exception:
                    page.goto(dest_url, wait_until="commit", timeout=30000)
                with ctrl.lock:
                    ctrl.status["connected"] = True
                    ctrl.status["current_url"] = page.url
        try:
            page.bring_to_front()
        except Exception:
            pass
        def _status_cb(msg):
            with ctrl.lock:
                ctrl.status["activity"] = msg
                log = ctrl.status.setdefault("action_log", [])
                log.append(f"{time.strftime('%H:%M:%S')} — {msg}")
                if len(log) > 25:
                    ctrl.status["action_log"] = log[-25:]

        def _stop_cb():
            ctrl.stop()

        with ctrl.lock:
            ctrl.stop_requested = False

        res = fill_approved_form_on_page(
            page,
            job_id,
            status_cb=_status_cb,
            stop_cb=_stop_cb,
            stop_check=lambda: ctrl.stop_requested,
        )
        with ctrl.lock:
            if ctrl.stop_requested:
                ctrl.status["activity"] = "Stopped by user (Ctrl+X)"
            elif not res.get("success"):
                ctrl.status["activity"] = res.get("error") or "Login/verification required"
            elif res.get("unanswered_questions"):
                qs = ", ".join(res["unanswered_questions"][:3])
                ctrl.status["activity"] = f"Filled {len(res.get('filled_fields', []))} fields • Need your input: {qs}"
            else:
                ctrl.status["activity"] = f"Prepared {len(res.get('filled_fields', []))} fields (awaiting your Submit click)"
        return res

    fut = _get_browser_executor().submit(_fill)
    try:
        result = fut.result(timeout=300)
    except Exception as exc:
        return jsonify({"success": False, "error": f"Browser auto-fill timed out or failed: {exc}"}), 504
    return jsonify(result), (200 if result.get("success") else 400)


@app.route('/api/browser-agent/fill-active-tab', methods=['POST'])
def api_browser_agent_fill_active_tab():
    """
    Triggered from the Chrome Extension to auto-fill whichever job tab the user
    currently has open (even after navigating or opening a new Apply tab).
    """
    from urllib.parse import urlparse
    from sheets.local_db import get_all_jobs
    from browser_agent.approval_manager import verify_approval_before_submit, approve_snapshot
    from browser_agent.application_assistant import prepare_application_for_review, fill_approved_form_on_page

    data = request.json or {}
    tab_url = (data.get('url') or '').strip()
    if not tab_url.startswith('http'):
        return jsonify({"success": False, "error": "Open a job application page first."}), 400

    ctrl = _get_browser_controller()
    mgr = _get_browser_manager()
    if not mgr.is_playwright_available():
        return jsonify({"success": False, "error": "Playwright is not installed."}), 400

    jobs = get_all_jobs() or []
    tab_tail = tab_url.split("?")[0].rstrip("/").split("/")[-1].lower()
    tab_host = (urlparse(tab_url).netloc or "").lower().lstrip("www.")
    matched_job = None
    for j in jobs:
        ju = (j.get("job_url") or j.get("url") or "").lower()
        if ju and (ju == tab_url.lower() or (tab_tail and len(tab_tail) > 3 and tab_tail in ju)):
            matched_job = j
            break
    if matched_job is None and tab_host:
        for j in jobs:
            ju = (j.get("job_url") or j.get("url") or "").lower()
            if tab_host in ju:
                matched_job = j
                break
    if matched_job is None and jobs:
        matched_job = jobs[0]
    if not matched_job:
        return jsonify({"success": False, "error": "No jobs found in tracker. Add or discover a job first."}), 404

    job_id = str(matched_job["id"])
    ok, _ = verify_approval_before_submit(job_id)
    if not ok:
        prep = prepare_application_for_review(job_id=job_id, destination_url=tab_url)
        if prep.get("success") and prep.get("snapshot", {}).get("snapshot_hash"):
            approve_snapshot(job_id, expected_hash=prep["snapshot"]["snapshot_hash"])

    def _fill_tab():
        with ctrl.lock:
            ctrl.stop_requested = False
            ctrl.paused = False
            ctrl.status["connected"] = True
            ctrl.status["activity"] = f"Extension Auto-Fill starting for {matched_job.get('company', 'job')}..."
        ctx = mgr.start()
        non_ui_pages = [
            p for p in ctx.pages
            if (p.url or "") and p.url != "about:blank" and "127.0.0.1:5000" not in p.url and "localhost:5000" not in p.url
        ]
        target_page = None
        for p in reversed(non_ui_pages):
            if (p.url or "").lower() == tab_url.lower():
                target_page = p
                break
        if target_page is None and tab_host:
            for p in reversed(non_ui_pages):
                if tab_host in (p.url or "").lower():
                    target_page = p
                    break
        if target_page is None and non_ui_pages:
            target_page = non_ui_pages[-1]
        if target_page is None:
            target_page = mgr.new_page()
            try:
                target_page.goto(tab_url, wait_until="domcontentloaded", timeout=60000)
            except Exception:
                target_page.goto(tab_url, wait_until="commit", timeout=30000)

        def _status_cb(msg):
            with ctrl.lock:
                ctrl.status["activity"] = msg
                log = ctrl.status.setdefault("action_log", [])
                log.append(f"{time.strftime('%H:%M:%S')} — {msg}")
                if len(log) > 40:
                    ctrl.status["action_log"] = log[-40:]

        res = fill_approved_form_on_page(
            target_page,
            job_id,
            status_cb=_status_cb,
            stop_cb=ctrl.stop,
            stop_check=lambda: ctrl.stop_requested,
            focus_tab=False,
        )
        with ctrl.lock:
            if ctrl.stop_requested:
                ctrl.status["activity"] = "Stopped by user — Manual Control Active"
            elif res.get("success"):
                ctrl.status["activity"] = f"Filled {len(res.get('filled_fields', []))} fields (awaiting Submit)"
            else:
                ctrl.status["activity"] = res.get("error") or "Form fill complete"

    _get_browser_executor().submit(_fill_tab)
    return jsonify({
        "success": True,
        "job_id": job_id,
        "company": matched_job.get("company", ""),
        "title": matched_job.get("title", ""),
        "message": f"Auto-filling {matched_job.get('company', 'current tab')}...",
    })


@app.route('/api/browser-agent/learned-answers', methods=['GET'])
def api_browser_agent_learned_answers():
    from sheets.local_db import get_learned_answers
    return jsonify({"success": True, "learned_answers": get_learned_answers()})


@app.route('/api/browser-agent/batch-fill', methods=['POST'])
def api_browser_agent_batch_fill():
    from browser_agent.approval_manager import verify_approval_before_submit, get_snapshot
    from browser_agent.application_assistant import fill_approved_form_on_page
    from sheets.local_db import get_job_by_id
    data = request.json or {}
    job_ids = [str(j).strip() for j in (data.get('job_ids') or []) if str(j).strip()][:100]
    if not job_ids:
        return jsonify({"success": False, "error": "Select at least one approved job."}), 400

    for jid in job_ids:
        ok, msg = verify_approval_before_submit(jid)
        if not ok:
            return jsonify({"success": False, "error": f"Job {jid}: {msg}"}), 403

    ctrl = _get_browser_controller()
    mgr = _get_browser_manager()
    if not mgr.is_playwright_available():
        return jsonify({"success": False, "error": "Playwright is not installed."}), 400

    def _batch():
        results = []
        total = len(job_ids)
        with ctrl.lock:
            ctrl.stop_requested = False
            ctrl.paused = False
            ctrl.status["connected"] = True
            ctrl.status["batch_progress"] = {"current": 0, "total": total, "current_job": "", "current_company": "", "completed": 0}

        def _append_log(msg):
            with ctrl.lock:
                ctrl.status["activity"] = msg
                log = ctrl.status.setdefault("action_log", [])
                log.append(f"{time.strftime('%H:%M:%S')} — {msg}")
                if len(log) > 40:
                    ctrl.status["action_log"] = log[-40:]

        for idx, jid in enumerate(job_ids, start=1):
            while ctrl.paused and not ctrl.stop_requested:
                _append_log(f"Batch paused at {idx}/{total}...")
                time.sleep(0.8)
            if ctrl.stop_requested:
                _append_log(f"Batch stopped by user at {idx - 1}/{total}")
                break

            snap = get_snapshot(jid) or {}
            job_rec = get_job_by_id(jid) or {}
            j_title = job_rec.get("title") or f"Job {jid}"
            j_comp = job_rec.get("company") or ""
            dest_url = snap.get("destination_url") or ""

            with ctrl.lock:
                ctrl.status["batch_progress"] = {
                    "current": idx,
                    "total": total,
                    "current_job": j_title,
                    "current_company": j_comp,
                    "completed": len(results),
                }
            _append_log(f"[{idx}/{total}] Opening {j_title} @ {j_comp}")

            page = mgr.new_page()
            if idx == 1:
                try:
                    page.bring_to_front()
                except Exception:
                    pass
            if dest_url:
                try:
                    page.goto(dest_url, wait_until="domcontentloaded", timeout=60000)
                except Exception:
                    try:
                        page.goto(dest_url, wait_until="commit", timeout=30000)
                    except Exception as exc:
                        results.append({"job_id": jid, "success": False, "error": str(exc)})
                        _append_log(f"[{idx}/{total}] Failed to open {j_comp}: {exc}")
                        continue

            res = fill_approved_form_on_page(
                page,
                jid,
                status_cb=lambda m, i=idx, t=total, c=j_comp: _append_log(f"[{i}/{t}] {c}: {m}"),
                stop_cb=ctrl.stop,
                stop_check=lambda: ctrl.stop_requested,
                focus_tab=(idx == 1),
                gate_wait_s=5,
            )
            filled_n = len(res.get("filled_fields", []))
            results.append({
                "job_id": jid,
                "title": j_title,
                "company": j_comp,
                "success": bool(res.get("success")),
                "filled_count": filled_n,
                "unanswered_count": len(res.get("unanswered_questions", [])),
                "page_url": res.get("page_url", ""),
                "error": res.get("error"),
            })
            if res.get("error"):
                _append_log(f"[{idx}/{total}] {j_comp}: {res['error']}")
            else:
                _append_log(f"[{idx}/{total}] {j_comp}: Filled {filled_n} fields (awaiting Submit)")

            # Brief pause between wave of 5 tabs so Chrome stays responsive
            if idx % 5 == 0 and idx < total and not ctrl.stop_requested:
                _append_log(f"Wave pause after {idx}/{total} tabs — review open tabs or continue...")
                time.sleep(1.5)

        with ctrl.lock:
            ctrl.status["batch_progress"] = {
                "current": len(results),
                "total": total,
                "current_job": "Complete" if not ctrl.stop_requested else "Stopped",
                "current_company": "",
                "completed": len(results),
            }
            ctrl.status["activity"] = f"Batch-filled {sum(1 for r in results if r.get('success'))}/{total} jobs (awaiting your Submit clicks)"
        return {"success": True, "results": results, "submitted": False}

    fut = _get_browser_executor().submit(_batch)
    if len(job_ids) > 5:
        return jsonify({
            "success": True,
            "async": True,
            "queued": len(job_ids),
            "message": f"Queued {len(job_ids)} jobs in waves of 5 tabs. Watch live progress in Dashboard or Chrome Extension.",
            "submitted": False,
        }), 202

    try:
        out = fut.result(timeout=240)
    except Exception as exc:
        return jsonify({"success": False, "error": f"Batch auto-fill timed out or failed: {exc}"}), 504
    return jsonify(out), 200

def run_server(port=None):
    port = int(port or os.getenv("PORT", 5000))
    use_dev = os.getenv("FLASK_ENV", "").lower() == "development" or os.getenv("FLASK_DEBUG", "0") == "1"

    def _auto_open_chromium_on_startup():
        import threading
        import time

        if os.getenv("AUTO_OPEN_CHROMIUM", "true").lower() == "false":
            return
        if use_dev and os.environ.get("WERKZEUG_RUN_MAIN") != "true":
            return

        def _boot():
            time.sleep(1.5)
            try:
                mgr = _get_browser_manager()
                ctrl = _get_browser_controller()
                if mgr.is_playwright_available():
                    def _start_ui():
                        ctx = mgr.start()
                        with ctrl.lock:
                            ctrl.status["connected"] = True
                            ctrl.status["activity"] = f"Viewing http://127.0.0.1:{port}/#/browser"
                        return len(ctx.pages)
                    _get_browser_executor().submit(_start_ui)
            except Exception as exc:
                print(f"Chromium auto-launch notice: {exc}")

        threading.Thread(target=_boot, daemon=True).start()

    _auto_open_chromium_on_startup()
    import threading as _threading
    _threading.Thread(target=ensure_ollama_running, kwargs={"wait_seconds": 8}, daemon=True).start()
    host = os.getenv("HOST", "127.0.0.1")
    if not use_dev:
        try:
            from waitress import serve
            print(f"🚀 Serving JobPulse AI locally on http://{host}:{port} (Waitress WSGI, 12 workers)")
            serve(app, host=host, port=port, threads=12, channel_timeout=300)
        except Exception as e:
            print(f"⚠️ Waitress launch notice: {e}, falling back to Flask threaded server...")
            app.run(host=host, port=port, threaded=True)
    else:
        print(f"Starting Job Finder & CV Creator Dashboard in debug mode on http://{host}:{port}")
        app.run(host=host, port=port, debug=True)


if __name__ == '__main__':
    run_server()

