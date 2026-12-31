from ai.jd_analyzer import extract_skills_heuristic
from ai.fact_validator import score_job_with_eligibility


def extract_and_analyze_jd(adapter, page, profile=None, preferences=None):
    """Extracts visible JD from the browser page via adapter and computes explainable match."""
    raw = adapter.extract_job_details(page)
    desc = raw.get("description", "")
    skills = extract_skills_heuristic(f"{raw.get('title', '')} {desc}")
    raw["skills"] = skills
    if profile is not None:
        raw["eligibility"] = score_job_with_eligibility(profile, raw, preferences)
    return raw
