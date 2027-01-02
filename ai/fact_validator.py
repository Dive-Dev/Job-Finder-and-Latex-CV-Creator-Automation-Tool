import re


def _extract_numbers(text):
    """Extracts numeric tokens (percentages, counts, durations) from text for grounding checks."""
    if not text:
        return set()
    return set(re.findall(r'\b\d+(?:\.\d+)?%?\b', str(text)))


def build_verified_kb(profile):
    """
    Constructs a Verified Candidate Knowledge Base from the user's stored profile.
    Only facts explicitly present in the profile are included.
    """
    profile = profile or {}
    skills = set()
    raw_skills = profile.get("skills", {})
    if isinstance(raw_skills, dict):
        for val in raw_skills.values():
            if isinstance(val, list):
                skills.update(str(s).strip() for s in val if str(s).strip())
            elif isinstance(val, str):
                skills.update(s.strip() for s in val.split(",") if s.strip())
    elif isinstance(raw_skills, list):
        skills.update(str(s).strip() for s in raw_skills if str(s).strip())

    experiences = []
    numbers = set()
    for exp in profile.get("experience", []) or []:
        if not isinstance(exp, dict):
            continue
        bullets = [str(b).strip() for b in (exp.get("bullets") or []) if str(b).strip()]
        for b in bullets:
            numbers.update(_extract_numbers(b))
        experiences.append({
            "company": str(exp.get("company", "")).strip(),
            "role": str(exp.get("role", exp.get("title", ""))).strip(),
            "dates": str(exp.get("dates", exp.get("duration", ""))).strip(),
            "bullets": bullets,
        })

    projects = []
    for proj in profile.get("projects", []) or []:
        if not isinstance(proj, dict):
            continue
        desc = str(proj.get("description", "")).strip()
        numbers.update(_extract_numbers(desc))
        projects.append({
            "name": str(proj.get("name", "")).strip(),
            "tech": proj.get("tech", []),
            "description": desc,
        })

    return {
        "name": str(profile.get("name", "")).strip(),
        "title": str(profile.get("title", "")).strip(),
        "summary": str(profile.get("summary", "")).strip(),
        "email": str(profile.get("email", "")).strip(),
        "phone": str(profile.get("phone", "")).strip(),
        "location": str(profile.get("location", "")).strip(),
        "linkedin": str(profile.get("linkedin", "")).strip(),
        "github": str(profile.get("github", "")).strip(),
        "portfolio": str(profile.get("portfolio", "")).strip(),
        "skills": sorted(skills),
        "skills_lower": {s.lower() for s in skills},
        "experiences": experiences,
        "projects": projects,
        "education": profile.get("education", []) or [],
        "certifications": profile.get("certifications", []) or [],
        "verified_numbers": numbers,
        "work_authorization": profile.get("work_authorization", {}),
        "relocation": profile.get("relocation", ""),
        "salary_expectation": profile.get("salary_expectation", ""),
        "experience_years_range": str(profile.get("experience_years_range", "")).strip(),
        "learned_answers": profile.get("learned_answers", {}) if isinstance(profile.get("learned_answers"), dict) else {},
    }


def validate_tailored_bullets(original_exp, tailored_exp, verified_kb):
    """
    Validates tailored experience entries against original experience and Verified KB.
    Rejects invented companies, roles, dates, or newly fabricated numeric metrics.
    Returns {"valid": bool, "violations": list[str], "sanitized_experience": list[dict]}.
    """
    violations = []
    sanitized = []
    kb_numbers = set(verified_kb.get("verified_numbers", set()))
    orig_list = original_exp or []

    for idx, orig in enumerate(orig_list):
        if not isinstance(orig, dict):
            continue
        orig_company = str(orig.get("company", "")).strip()
        orig_role = str(orig.get("role", orig.get("title", ""))).strip()
        orig_dates = str(orig.get("dates", orig.get("duration", ""))).strip()
        orig_bullets = [str(b).strip() for b in (orig.get("bullets") or []) if str(b).strip()]

        cand = tailored_exp[idx] if idx < len(tailored_exp or []) and isinstance(tailored_exp[idx], dict) else orig
        cand_company = str(cand.get("company", orig_company)).strip()
        cand_role = str(cand.get("role", cand.get("title", orig_role))).strip()
        cand_dates = str(cand.get("dates", cand.get("duration", orig_dates))).strip()

        if orig_company and cand_company.lower() != orig_company.lower():
            violations.append(f"Company mismatch at index {idx}: '{cand_company}' != '{orig_company}'")
        if orig_role and cand_role.lower() != orig_role.lower():
            violations.append(f"Role mismatch at index {idx}: '{cand_role}' != '{orig_role}'")
        if orig_dates and cand_dates.lower() != orig_dates.lower():
            violations.append(f"Dates mismatch at index {idx}: '{cand_dates}' != '{orig_dates}'")

        orig_nums = set(kb_numbers)
        for b in orig_bullets:
            orig_nums.update(_extract_numbers(b))

        safe_bullets = []
        cand_bullets = cand.get("bullets") or []
        for b_idx, b in enumerate(cand_bullets):
            b_str = str(b).strip()
            new_nums = _extract_numbers(b_str) - orig_nums
            if new_nums:
                violations.append(f"Unverified numeric claim {sorted(new_nums)} in bullet {b_idx} at {orig_company}")
                # Fall back to original bullet if available instead of keeping fabricated metric
                if b_idx < len(orig_bullets):
                    safe_bullets.append(orig_bullets[b_idx])
                continue
            safe_bullets.append(b_str)

        if not safe_bullets and orig_bullets:
            safe_bullets = list(orig_bullets)

        entry = dict(orig)
        entry["bullets"] = safe_bullets
        sanitized.append(entry)

    return {
        "valid": len(violations) == 0,
        "violations": violations,
        "sanitized_experience": sanitized,
    }


def score_job_with_eligibility(profile, job, preferences=None):
    """
    Explainable weighted scoring + hard eligibility gates.
    Weights: Skills (50%), Role alignment (20%), Location/Work-mode (15%), Experience (15%).
    """
    preferences = preferences or {}
    kb = build_verified_kb(profile)
    cand_skills_lower = kb["skills_lower"]

    job_title = str(job.get("title", "")).strip()
    job_loc = str(job.get("location", "")).strip()
    job_desc = str(job.get("description", "")).strip()
    job_skills = job.get("skills") or []
    if isinstance(job_skills, str):
        job_skills = [s.strip() for s in job_skills.split(",") if s.strip()]

    matched = [s for s in job_skills if str(s).strip().lower() in cand_skills_lower]
    missing = [s for s in job_skills if str(s).strip().lower() not in cand_skills_lower]
    if job_skills:
        skills_pct = round((len(matched) / len(job_skills)) * 100.0, 1)
    else:
        # Check skill overlap in description if structured skills absent
        desc_low = job_desc.lower()
        found = [s for s in kb["skills"] if s.lower() in desc_low]
        matched = found[:8]
        skills_pct = min(85.0, round(len(found) * 12.0, 1)) if found else 40.0

    # Role alignment
    target_roles = str(preferences.get("target_roles", profile.get("title", ""))).lower()
    role_tokens = [t.strip() for t in re.split(r'[,/]+', target_roles) if t.strip()]
    role_score = 100.0 if any(rt in job_title.lower() for rt in role_tokens) else 55.0

    # Location / work-mode alignment
    pref_loc = str(preferences.get("target_location", kb.get("location", ""))).lower()
    loc_tokens = [t.strip() for t in re.split(r'[,/;]+', pref_loc) if t.strip()]
    jl_low = job_loc.lower()
    if not loc_tokens or "remote" in jl_low or any(t in jl_low for t in loc_tokens):
        loc_score = 100.0
    else:
        loc_score = 45.0

    # Experience heuristic
    exp_score = 80.0 if kb["experiences"] else 50.0

    weighted = round((skills_pct * 0.50) + (role_score * 0.20) + (loc_score * 0.15) + (exp_score * 0.15), 1)

    # Hard eligibility gates
    reasons = []
    eligible = True
    require_sponsorship = bool(preferences.get("require_sponsorship", False))
    desc_low = job_desc.lower()
    if require_sponsorship and any(p in desc_low for p in ("no visa sponsorship", "without sponsorship", "citizenship required", "security clearance required")):
        eligible = False
        reasons.append("Rejected: job explicitly states no visa sponsorship or citizenship/clearance requirement.")

    min_threshold = float(preferences.get("min_match_threshold", 0) or 0)
    if weighted < min_threshold:
        eligible = False
        reasons.append(f"Below minimum score threshold ({weighted}% < {min_threshold}%).")

    if eligible:
        reasons.append(f"Skills match {skills_pct}% ({len(matched)} matched, {len(missing)} missing); location score {loc_score}%.")

    strategy = (
        f"Emphasize verified skills ({', '.join(matched[:5])}) and highlight projects/experience aligned with {job_title}."
        if matched else f"Highlight core verified background for {job_title}."
    )

    return {
        "score": weighted,
        "skills_match_pct": skills_pct,
        "matched_skills": matched,
        "missing_skills": missing,
        "eligible": eligible,
        "reasons": reasons,
        "tailoring_strategy": strategy,
    }
