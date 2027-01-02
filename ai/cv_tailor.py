import re
import json
from ai.jd_analyzer import get_gemini_model
from utils.parser import clean_json

try:
    from ai.skill_catalog import normalize_skill, get_skill_weight, ALIAS_TO_CANONICAL
    _CATALOG_AVAILABLE = True
except ImportError:
    _CATALOG_AVAILABLE = False
    def normalize_skill(s): return s.strip().lower() if s else ""
    def get_skill_weight(_): return 1
    ALIAS_TO_CANONICAL = {}


def _normalize_skill_set(raw_skills):
    """Converts a raw list/string of skills to a set of normalized canonical forms."""
    normalized = set()
    if isinstance(raw_skills, dict):
        for cat, slist in raw_skills.items():
            if isinstance(slist, list):
                for s in slist:
                    normalized.add(normalize_skill(s))
            elif isinstance(slist, str):
                for s in slist.split(','):
                    normalized.add(normalize_skill(s.strip()))
    elif isinstance(raw_skills, list):
        for s in raw_skills:
            normalized.add(normalize_skill(s))
    elif isinstance(raw_skills, str):
        for s in raw_skills.split(','):
            normalized.add(normalize_skill(s.strip()))
    normalized.discard("")
    return normalized


def _skills_match(profile_skill, job_skill):
    """
    Checks if a profile skill satisfies a job skill requirement using:
    1. Exact canonical match
    2. Substring containment
    3. Alias/synonym resolution via catalog
    """
    ps = normalize_skill(profile_skill)
    js = normalize_skill(job_skill)
    if ps == js:
        return True
    if ps in js or js in ps:
        return True
    # Partial word match (min 3 chars)
    if len(ps) >= 3 and len(js) >= 3:
        ps_words = set(ps.split())
        js_words = set(js.split())
        if ps_words & js_words:
            return True
    return False


def calculate_ats_match(profile, job_data):
    """
    Computes accurate ATS match score between candidate profile and job requirements.
    Uses synonym/alias matching via skill_catalog + weighted scoring for critical skills.
    Penalizes missing critical skills. Returns scores between 35-98%.
    """
    # Build normalized profile skill set from nested dict or flat list
    profile_skills_raw = profile.get("skills", {})
    profile_skills = _normalize_skill_set(profile_skills_raw)

    # Also extract skills mentioned in experience bullets
    for exp in profile.get("experience", []):
        for bullet in exp.get("bullets", []):
            # Heuristically extract capitalized technology names from bullets
            cap_words = re.findall(r'\b([A-Z][a-zA-Z0-9+#.]{1,})\b', bullet)
            for w in cap_words:
                ns = normalize_skill(w)
                if ns:
                    profile_skills.add(ns)

    # Build normalized job skill set
    raw_job_skills = job_data.get("skills", [])
    if not raw_job_skills and job_data.get("keywords"):
        raw_job_skills = job_data.get("keywords", [])
    job_skills = _normalize_skill_set(raw_job_skills)

    # Also extract skills from JD description text (heuristic)
    if not job_skills or len(job_skills) < 3:
        desc = job_data.get("description", "")
        if desc:
            from ai.jd_analyzer import heuristic_analyze_jd
            try:
                parsed = heuristic_analyze_jd(desc[:3000])
                for s in parsed.get("skills", []):
                    job_skills.add(normalize_skill(s))
            except Exception:
                pass

    # Seniority context
    title = (job_data.get("title") or job_data.get("role") or "").lower()
    profile_title = (profile.get("title") or "").lower()

    leadership_kw = ["staff", "principal", "lead", "director", "architect", "head", "vp"]
    senior_kw = ["senior", "sr", "experienced", "iii", "iv", "level 5", "level 6", "l5", "l6"]
    entry_kw = ["junior", "jr", "entry", "intern", "associate", "graduate", "i", "ii", "l1", "l2"]

    is_leadership_job = any(k in title for k in leadership_kw)
    is_senior_job = any(k in title for k in senior_kw)
    is_entry_job = any(k in title for k in entry_kw)
    user_is_senior = any(k in profile_title for k in senior_kw + leadership_kw)
    user_is_leadership = any(k in profile_title for k in leadership_kw)

    # ── No job skills detected — conservative high score
    if not job_skills:
        growth_level = "Target Fit"
        growth_score = 88
        growth_insights = "Solid role alignment. Matches core technical capabilities."
        return {
            "score": 85,
            "growth_score": growth_score,
            "growth_level": growth_level,
            "growth_insights": growth_insights,
            "matched_skills": [s.title() for s in list(profile_skills)[:5]],
            "missing_skills": [],
            "recommendations": ["Ensure key keywords from the JD are mirrored in your experience bullets."]
        }

    # ── Weighted skill matching ──
    total_weight = 0
    matched_weight = 0
    matched_skills = []
    missing_skills = []
    critical_missing = []

    for js in job_skills:
        weight = get_skill_weight(js) if _CATALOG_AVAILABLE else 1
        total_weight += weight
        # Check if any profile skill satisfies this requirement
        found = any(_skills_match(ps, js) for ps in profile_skills)
        if found:
            matched_weight += weight
            matched_skills.append(js)
        else:
            missing_skills.append(js)
            if weight >= 3:
                critical_missing.append(js)

    ratio = matched_weight / total_weight if total_weight > 0 else 0.8

    # Score: 35–98, penalize for critical missing skills
    score = int(min(98, max(35, round(ratio * 100))))
    if critical_missing:
        penalty = min(20, len(critical_missing) * 5)
        score = max(35, score - penalty)

    # Core-stack exclusion & seniority filter (when configured in profile or title)
    excluded_core = [s.strip().lower() for s in (profile.get("excluded_core_skills") or []) if s and s.strip()]
    core_mismatch = []
    for ex in excluded_core:
        ex_pat = r'\b' + re.escape(ex) + r'\b'
        if re.search(ex_pat, title) or any(ex == normalize_skill(js) for js in job_skills):
            if not any(_skills_match(ps, ex) for ps in profile_skills):
                core_mismatch.append(ex)

    if core_mismatch:
        score = max(35, score - min(25, len(core_mismatch) * 12))

    # ── Growth level & trajectory ──
    growth_score = score
    if is_leadership_job:
        if user_is_leadership:
            growth_level = "Leadership"
            growth_score = min(96, score + 5)
            growth_insights = "Matches your leadership and architectural track record. High-impact strategic role."
        elif user_is_senior:
            growth_level = "Stretch / Growth"
            growth_score = min(95, score + 12)
            growth_insights = "Premier promotion trajectory! Excellent step up from Senior into Staff/Lead engineering."
        else:
            growth_level = "Experience Mismatch (Senior/Lead)"
            growth_score = max(35, score - 15)
            growth_insights = "Requires senior/leadership experience beyond 0-2 years target."
    elif is_senior_job:
        if user_is_senior:
            growth_level = "Target Fit"
            growth_score = min(98, score + 4)
            growth_insights = "Direct seniority match. High conversion likelihood for interview calls."
        else:
            growth_level = "Experience Mismatch (Senior)"
            growth_score = max(40, score - 12)
            growth_insights = "Asks for senior/3+ years experience; prioritize 0-2 year junior/associate roles."
    elif is_entry_job:
        if user_is_senior:
            growth_level = "Foundation"
            growth_score = max(50, score - 10)
            growth_insights = "Foundation role. May underutilize your full technical bandwidth."
        else:
            growth_level = "Target Fit (0-2 yrs)"
            growth_score = min(98, score + 6)
            growth_insights = "Strong 0-2 year junior/associate match aligned with your core stack."
    else:
        if user_is_senior:
            growth_level = "Lateral / Safe Bet"
            growth_score = score
            growth_insights = "Comfortable lateral technical alignment."
        else:
            growth_level = "Target Fit"
            growth_score = min(95, score + 5)
            growth_insights = "Strong core fit for current career phase."

    recommendations = []
    if core_mismatch:
        recommendations.append(
            f"Core stack warning: Role emphasizes {', '.join(s.upper() if len(s) <= 3 else s.title() for s in core_mismatch)} which is outside your core focus."
        )
    if critical_missing:
        recommendations.append(
            f"🔴 Critical gap: Add projects/experience for: {', '.join(s.title() for s in critical_missing[:4])}."
        )
    if missing_skills and not critical_missing:
        recommendations.append(
            f"Add projects or experience demonstrating: {', '.join(s.title() for s in missing_skills[:4])}."
        )
    recommendations.append("Tailor your work experience bullets using the STAR formula: 'Accomplished [X] as measured by [Y] by doing [Z]'.")
    recommendations.append("Place high-priority technical skills at the top of your Skills section for ATS robots.")

    return {
        "score": score,
        "growth_score": growth_score,
        "growth_level": growth_level,
        "growth_insights": growth_insights,
        "matched_skills": [m.title() for m in matched_skills],
        "missing_skills": [m.title() for m in missing_skills],
        "critical_missing": [m.title() for m in critical_missing],
        "core_mismatch": core_mismatch,
        "recommendations": recommendations
    }


def parse_posted_timestamp(posted_str):
    """
    Converts relative ('Just now', '2 hours ago', '3 days ago') or ISO date strings
    into an epoch timestamp for sorting latest-posted jobs first.
    """
    if not posted_str:
        return 0.0
    import datetime as _dt
    s = str(posted_str).strip()
    now = _dt.datetime.now()

    # Check embedded or standalone ISO date YYYY-MM-DD
    iso_m = re.search(r'(\d{4}-\d{2}-\d{2})', s)
    if iso_m:
        try:
            return _dt.datetime.strptime(iso_m.group(1), "%Y-%m-%d").timestamp()
        except Exception:
            pass

    low = s.lower()
    if any(k in low for k in ("just now", "today", "few seconds", "moments ago", "active")):
        return now.timestamp()
    if "yesterday" in low:
        return (now - _dt.timedelta(days=1)).timestamp()

    m = re.search(r'(\d+)\s*\+?\s*(minute|min|hour|hr|day|week|wk|month|mo)s?', low)
    if m:
        val = int(m.group(1))
        unit = m.group(2)
        if unit.startswith("min"):
            return (now - _dt.timedelta(minutes=val)).timestamp()
        if unit.startswith("h"):
            return (now - _dt.timedelta(hours=val)).timestamp()
        if unit.startswith("d"):
            return (now - _dt.timedelta(days=val)).timestamp()
        if unit.startswith("w"):
            return (now - _dt.timedelta(weeks=val)).timestamp()
        if unit.startswith("mo"):
            return (now - _dt.timedelta(days=val * 30)).timestamp()
    return 0.0


def tailor_profile_for_job_pdf(profile, job_data):
    """
    Produces a JD-tailored copy of the verified candidate profile (reordering skills & projects
    by relevance to the retrieved JD and aligning summary phrasing) without fabricating any facts.
    """
    import copy
    if not profile or not job_data:
        return profile
    p = copy.deepcopy(profile)
    jd_blob = " ".join([
        str(job_data.get("title") or job_data.get("role") or ""),
        str(job_data.get("description") or ""),
        " ".join(job_data.get("skills") or []) if isinstance(job_data.get("skills"), list) else str(job_data.get("skills") or ""),
    ]).lower()
    if not jd_blob.strip():
        return p

    # 1. Reorder skills in each category so JD-matching skills appear first
    raw_skills = p.get("skills")
    if isinstance(raw_skills, dict):
        for cat, items in raw_skills.items():
            if isinstance(items, list):
                items.sort(key=lambda s: (0 if str(s).lower() in jd_blob else 1))

    # 2. Reorder projects so projects mentioning JD keywords appear first
    projects = p.get("projects")
    if isinstance(projects, list) and projects:
        jd_tokens = {w for w in re.findall(r'[a-z0-9\+\#\.]{2,}', jd_blob) if len(w) > 2}
        def _proj_score(pr):
            blob = (str(pr.get("name", "")) + " " + str(pr.get("tech", "")) + " " + " ".join(pr.get("bullets") or [])).lower()
            return sum(1 for tok in jd_tokens if tok in blob)
        projects.sort(key=_proj_score, reverse=True)

    return p


def location_matches(job_location, target_location):
    """
    Checks whether a job's location matches the user's requested target_location.
    Prevents stray foreign/remote-US/other-city jobs from slipping through.
    """
    if not target_location or target_location.strip().lower() in ("any", "all", "worldwide", "global"):
        return True

    tl = target_location.lower().strip()
    jl = (job_location or "").lower().strip()

    # Reject explicit placeholder / unknown locations only if they conflict in text,
    # otherwise unknown/empty location is rejected when a specific country/city is requested.
    if not jl or jl in ("remote / specified in posting", "not specified", "n/a"):
        return False

    tl_tokens = [t.strip() for t in re.split(r'[,/;]+', tl) if t.strip()]
    generic_countries = {"india", "germany", "deutschland", "remote", "any"}
    specific_tokens = [t for t in tl_tokens if t not in generic_countries]

    alias_map = {
        "bengaluru": ["bengaluru", "bangalore", "karnataka"],
        "bangalore": ["bengaluru", "bangalore", "karnataka"],
        "mumbai": ["mumbai", "bombay", "maharashtra"],
        "pune": ["pune", "maharashtra"],
        "hyderabad": ["hyderabad", "telangana"],
        "chennai": ["chennai", "madras", "tamil nadu"],
        "kolkata": ["kolkata", "calcutta", "west bengal"],
        "kochi": ["kochi", "cochin", "ernakulam", "kerala"],
        "delhi": ["delhi", "new delhi", "ncr", "gurgaon", "gurugram", "noida"],
        "gurgaon": ["gurgaon", "gurugram", "ncr", "delhi", "haryana"],
        "gurugram": ["gurgaon", "gurugram", "ncr", "delhi", "haryana"],
        "noida": ["noida", "ncr", "delhi", "uttar pradesh"],
    }

    india_cities = {
        "india", "bengaluru", "bangalore", "hyderabad", "mumbai", "bombay", "pune",
        "chennai", "kolkata", "kochi", "ahmedabad", "jaipur", "gurgaon", "gurugram",
        "noida", "delhi", "new delhi", "ncr", "chandigarh", "indore", "karnataka",
        "maharashtra", "telangana", "tamil nadu", "kerala", "haryana", "uttar pradesh"
    }
    foreign_markers = (
        "united states", "usa", "u.s.", "san francisco", "new york", "seattle", "austin",
        "boston", "chicago", "los angeles", "california", "texas", "north america",
        "canada", "toronto", "vancouver", "united kingdom", "uk", "london", "manchester",
        "germany", "deutschland", "berlin", "munich", "münchen", "frankfurt", "hamburg",
        "france", "paris", "netherlands", "amsterdam", "singapore", "australia", "sydney",
        "melbourne", "dubai", "uae", "ireland", "dublin", "poland", "spain", "japan", "tokyo",
        "emea", "latam"
    )

    wants_india = "india" in tl_tokens or any(t in india_cities for t in tl_tokens)
    if wants_india:
        # Reject if job explicitly mentions a non-India country/region/city
        if any(re.search(r'\b' + re.escape(fm) + r'\b', jl) for fm in foreign_markers):
            return False
        if re.search(r'\b(us|uk|eu|ca|au|de|sg)\b', jl) and "india" not in jl:
            return False

    # Build allowed aliases for the requested target_location
    allowed = set(specific_tokens)
    for tok in specific_tokens:
        if tok in alias_map:
            allowed.update(alias_map[tok])
    if not specific_tokens and wants_india:
        allowed.update(india_cities)

    # Allow "Remote, India" / "Remote" ONLY when user chose country-wide ("India") or explicitly asked for "Remote"
    wants_remote = "remote" in tl_tokens
    if "remote" in jl or "work from home" in jl or "wfh" in jl:
        if wants_remote:
            if not wants_india or "india" in jl or not any(c in jl for c in (",", "-")):
                return True
        elif not specific_tokens and wants_india:
            if "india" in jl or not any(c in jl for c in (",", "-")):
                return True
            if any(ic in jl for ic in india_cities):
                return True

    if any(len(a) >= 2 and re.search(r'\b' + re.escape(a) + r'\b', jl) for a in allowed):
        return True

    # If user asked for a broad country like "India", any Indian city matches
    if wants_india and not specific_tokens:
        return any(re.search(r'\b' + re.escape(ic) + r'\b', jl) for ic in india_cities)

    return False


def is_job_eligible_for_profile(profile, job_data, match_data=None, target_location=None):
    """
    Enforces candidate instructions (experience range, target location, and excluded core skills)
    before saving any discovered job into the database.
    Returns (eligible: bool, reason: str).
    """
    if not profile:
        return True, "ok"

    title = (job_data.get("title") or job_data.get("role") or "").lower()
    desc = (job_data.get("description") or "").lower()
    job_loc = (job_data.get("location") or "").strip()
    exp_range = (profile.get("experience_years_range") or "").lower()
    profile_title = (profile.get("title") or "").lower()
    user_is_senior = any(k in profile_title for k in ("senior", "staff", "principal", "lead", "director", "architect"))

    # 1. Experience level gate for 0-2 years / junior candidates
    if ("0-2" in exp_range or "0–2" in exp_range) and not user_is_senior:
        senior_title_kw = (
            "senior", "sr.", "sr", "staff", "principal", "lead",
            "director", "architect", "head of", "vp", "manager",
            "mid-level", "mid level", "intermediate", "experienced",
            "ii", "iii", "iv", "l4", "l5", "l6",
            "sde-2", "sde 2", "sde2", "sde ii", "swe ii", "swe 2", "swe2",
            "engg 2", "engineer 2", "developer 2", "level 2", "level 3"
        )
        for kw in senior_title_kw:
            if re.search(r'\b' + re.escape(kw.strip()) + r'\b', title):
                return False, f"Title requires senior/mid-level ({kw.strip()})"

        if re.search(r'\b([3-9]|1[0-5])\s*[-–to]*\s*([3-9]|1[0-5])?\s*\+?\s*(years|yrs)\b', desc):
            return False, "Description requires 3+ years of experience (target: 0-2 years)"
        if re.search(r'\b2\s*[-–to]+\s*([4-9]|1[0-5])\s*\+?\s*(years|yrs)\b', desc):
            return False, "Description requires 2-4+ years of experience (target: 0-2 years)"
        if re.search(r'\b(minimum|min\.?|at least)\s*([3-9]|1[0-5])\s*\+?\s*(years|yrs)\b', desc):
            return False, "Description requires minimum 3+ years of experience (target: 0-2 years)"

    # 2. Target location gate (respects explicit search location or profile location)
    effective_loc = target_location or profile.get("location") or ""
    if effective_loc and not location_matches(job_loc, effective_loc):
        return False, f"Location '{job_loc or 'Unspecified'}' does not match target '{effective_loc}'"

    # 3. Excluded core skills gate (e.g. Java, Go, Terraform, Kubernetes at core)
    excluded_core = [s.strip().lower() for s in (profile.get("excluded_core_skills") or []) if s and s.strip()]
    if excluded_core:
        for ex in excluded_core:
            if re.search(r'\b' + re.escape(ex) + r'\b', title):
                return False, f"Title requires excluded core skill: {ex}"

        if match_data and match_data.get("core_mismatch"):
            return False, f"Core stack mismatch: {', '.join(match_data['core_mismatch'])}"

    return True, "ok"

def tailor_bullet_points(profile, job_data):
    """
    Rewrites and customizes resume bullet points to highlight skills
    matching the job description using Local LLM (Ollama/LM Studio) or Gemini.
    """
    from ai.local_llm import query_llm

    prompt = f"""
    You are an expert ATS resume optimizer.
    Given this candidate's work experience and target job, rewrite their experience bullet points
    to directly incorporate target keywords, quantify achievements, and follow the Google XYZ formula:
    "Accomplished [X] as measured by [Y], by doing [Z]".

    Target Job:
    Role: {job_data.get('title') or job_data.get('role')}
    Company: {job_data.get('company')}
    Required Skills: {', '.join(job_data.get('skills', []))}
    JD Snippet: {job_data.get('description', '')[:500]}

    Candidate Experience:
    {json.dumps(profile.get('experience', []), indent=2)}

    Return ONLY raw JSON with the optimized experience array:
    [
      {{
        "company": "...",
        "role": "...",
        "location": "...",
        "dates": "...",
        "bullets": ["Rewritten bullet 1", "Rewritten bullet 2"]
      }}
    ]
    """

    system_prompt = "You are an expert ATS resume optimizer. Output only valid raw JSON array of experience."

    try:
        llm_res = query_llm(prompt, system_prompt=system_prompt, json_mode=True)
        if llm_res.get("success") and llm_res.get("text"):
            parsed = clean_json(llm_res["text"])
            if isinstance(parsed, list) and len(parsed) > 0:
                return parsed
    except Exception as e:
        print(f"Error tailoring bullets with Local LLM: {e}")

    # Heuristic STAR-formula tailoring fallback
    # Even without LLM, we inject job keywords into bullets meaningfully
    tailored_experience = []
    target_skills = job_data.get("skills", [])
    job_title = job_data.get("title") or job_data.get("role") or "Software Engineering"
    company_name = job_data.get("company", "the company")
    
    # Top skills to weave into bullets
    top_target = target_skills[:5] if target_skills else []
    skills_str = ", ".join(top_target[:3]) if top_target else "core technologies"

    for exp in profile.get("experience", []):
        exp_copy = dict(exp)
        bullets = [str(b).strip() for b in (exp.get("bullets") or []) if str(b).strip()]
        # Never invent metrics or inject skills the candidate does not possess;
        # prioritize bullets that naturally mention verified/matching target skills.
        scored = []
        for idx, b in enumerate(bullets):
            hits = sum(1 for sk in top_target if sk.lower() in b.lower())
            scored.append((hits, -idx, b))
        scored.sort(reverse=True)
        exp_copy["bullets"] = [item[2] for item in scored]
        tailored_experience.append(exp_copy)
    return tailored_experience

def generate_cold_outreach(profile, job_data):
    """
    Generates personalized cold email and LinkedIn message for applying using Local LLM.
    """
    from ai.local_llm import query_llm

    candidate_name = profile.get("name", "Applicant")
    role_title = job_data.get("title") or job_data.get("role") or "Software Engineer"
    company_name = job_data.get("company", "the team")
    key_skills = ", ".join(job_data.get("skills", [])[:3])

    prompt = f"""
    Write a high-converting, polite, and punchy Cold Outreach message for LinkedIn and a Cover Letter / Email
    from candidate {candidate_name} applying for {role_title} at {company_name}.
    Target Skills: {key_skills}
    Candidate Profile Summary: {json.dumps(profile.get('skills', {}))}

    Return ONLY raw JSON:
    {{
      "linkedin_message": "...",
      "email_subject": "...",
      "email_body": "..."
    }}
    """

    system_prompt = "You are an executive career coach and recruiter. Output valid raw JSON only."

    try:
        llm_res = query_llm(prompt, system_prompt=system_prompt, json_mode=True)
        if llm_res.get("success") and llm_res.get("text"):
            parsed = clean_json(llm_res["text"])
            if parsed and parsed.get("linkedin_message"):
                return parsed
    except Exception as e:
        print(f"Error generating outreach with Local LLM: {e}")

    # Improved fallback template with actual candidate name
    recruiter_greeting = "Hi there"
    linkedin_msg = (
        f"{recruiter_greeting},\n\n"
        f"I came across the {role_title} role at {company_name} and was excited by the opportunity. "
        f"With my background in {key_skills or 'full-stack engineering'} and a proven track record of building "
        f"high-performance systems, I'd love to connect and explore how I can add immediate value to {company_name}.\n\n"
        f"Best regards,\n{candidate_name}"
    )
    email_subject = f"Application: {role_title} - {candidate_name}"
    email_body = (
        f"Dear {company_name} Hiring Team,\n\n"
        f"I am writing to express my strong interest in the {role_title} opening. "
        f"Having worked extensively with {key_skills or 'core software technologies'}, I have delivered scalable solutions "
        f"and thrive in fast-paced engineering teams.\n\n"
        f"I have attached my tailored CV for your review. I would welcome the opportunity to discuss how my skill set aligns with your team's objectives.\n\n"
        f"Thank you for your time and consideration.\n\n"
        f"Warm regards,\n{candidate_name}\n{profile.get('email', '')} | {profile.get('phone', '')}"
    )
    return {
        "linkedin_message": linkedin_msg,
        "email_subject": email_subject,
        "email_body": email_body
    }
