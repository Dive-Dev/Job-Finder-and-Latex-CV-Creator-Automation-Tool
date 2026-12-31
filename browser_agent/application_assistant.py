from ai.fact_validator import build_verified_kb, score_job_with_eligibility
from browser_agent.approval_manager import prepare_review_snapshot, verify_approval_before_submit, get_snapshot
from browser_agent.form_inspector import map_fields_to_verified_kb
from sheets.local_db import get_job_by_id, get_user_profile


def fill_approved_form_on_page(page, job_id):
    """
    Fills verified answers and uploads the approved resume PDF on an open Playwright page.
    Strictly enforces USER_APPROVED + immutable snapshot hash, and NEVER clicks Submit.
    """
    ok, msg = verify_approval_before_submit(job_id)
    if not ok:
        return {"success": False, "error": msg}

    snap = get_snapshot(job_id) or {}
    answers = snap.get("answers") or {}
    resume_path = snap.get("resume_path") or ""
    filled = []

    inputs = page.locator("form input, form textarea")
    for idx in range(min(inputs.count(), 60)):
        el = inputs.nth(idx)
        t = (el.get_attribute("type") or "text").lower()
        if t == "file" and resume_path:
            import os
            if os.path.exists(resume_path):
                el.set_input_files(resume_path)
                filled.append("resume_pdf")
            continue
        if t in ("hidden", "submit", "button", "checkbox", "radio"):
            continue
        label = (el.get_attribute("aria-label") or el.get_attribute("placeholder") or el.get_attribute("name") or "").strip()
        for k, val in answers.items():
            if val and (k.lower() in label.lower() or label.lower() in k.lower()):
                el.fill(str(val))
                filled.append(label or k)
                break

    return {"success": True, "filled_fields": filled, "submitted": False}


def prepare_application_for_review(job_id, form_fields=None, resume_path="", cover_letter_path="", destination_url=None):
    """
    Prepares an application package for mandatory human review:
    - Builds Verified Candidate KB
    - Scores eligibility
    - Maps form fields without fabricating sensitive declarations
    - Creates an immutable REVIEW_PENDING snapshot
    """
    job = get_job_by_id(job_id)
    if not job:
        return {"success": False, "error": f"Job '{job_id}' not found."}
    profile = get_user_profile() or {}
    kb = build_verified_kb(profile)
    eligibility = score_job_with_eligibility(profile, job)
    prepared_answers, missing_fields = map_fields_to_verified_kb(form_fields or [], kb)

    dest = destination_url or job.get("job_url") or job.get("career_page_url") or ""
    res_path = resume_path or job.get("pdf_filename") or ""
    snap = prepare_review_snapshot(
        job_id=job_id,
        destination_url=dest,
        resume_path=res_path,
        cover_letter_path=cover_letter_path,
        answers=prepared_answers,
        missing_fields=missing_fields,
    )
    return {
        "success": True,
        "snapshot": snap,
        "eligibility": eligibility,
        "prepared_answers": prepared_answers,
        "missing_fields": missing_fields,
    }
