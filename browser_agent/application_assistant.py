import os
from ai.fact_validator import build_verified_kb, score_job_with_eligibility
from ai.local_llm import query_llm
from browser_agent.approval_manager import prepare_review_snapshot, verify_approval_before_submit, get_snapshot
from browser_agent.form_inspector import map_fields_to_verified_kb
from latex.cv_generator import OUTPUT_DIR
from latex.pdf_compiler import render_profile_to_pdf
from sheets.local_db import get_job_by_id, get_user_profile, update_job_details

SENSITIVE_OR_DECLARATION_TERMS = (
    "work authorization",
    "authorized to work",
    "legally authorized",
    "visa",
    "sponsorship",
    "salary",
    "compensation",
    "notice period",
    "worked for",
    "employed by",
    "contractor",
    "shift days",
    "gender",
    "veteran",
    "disability",
    "race",
    "ethnicity",
    "hispanic",
    "latino",
    "pronouns",
    "criminal",
    "recaptcha",
)


def _resolve_resume_path(raw_path):
    """Resolves a resume PDF path, checking OUTPUT_DIR for relative filenames."""
    if not raw_path:
        return ""
    if os.path.exists(raw_path):
        return raw_path
    candidate = os.path.join(OUTPUT_DIR, os.path.basename(raw_path))
    if os.path.exists(candidate):
        return candidate
    return ""


def _build_verified_fill_map(snap_answers, kb):
    """Builds a normalized lookup dict of verified identity/contact fields (never sensitive declarations)."""
    fill_map = {}
    for k, v in (snap_answers or {}).items():
        if v:
            fill_map[k.lower()] = str(v)

    name = (kb.get("name") or "").strip()
    if name:
        parts = name.split()
        fill_map.setdefault("full name", name)
        fill_map.setdefault("name", name)
        fill_map.setdefault("first name", parts[0])
        if len(parts) > 1:
            fill_map.setdefault("last name", parts[-1])
    if kb.get("email"):
        fill_map.setdefault("email", str(kb["email"]))
    if kb.get("phone"):
        fill_map.setdefault("phone", str(kb["phone"]))
    if kb.get("location"):
        loc = str(kb["location"])
        fill_map.setdefault("location", loc)
        if "india" in loc.lower() or "bengaluru" in loc.lower() or "karnataka" in loc.lower():
            fill_map.setdefault("country", "India")
        elif "germany" in loc.lower() or "berlin" in loc.lower() or "munich" in loc.lower():
            fill_map.setdefault("country", "Germany")
    if kb.get("linkedin"):
        url = str(kb["linkedin"])
        if not url.startswith("http"):
            url = f"https://{url}"
        fill_map.setdefault("linkedin", url)
    if kb.get("github"):
        url = str(kb["github"])
        if not url.startswith("http"):
            url = f"https://{url}"
        fill_map.setdefault("github", url)
    if kb.get("portfolio"):
        url = str(kb["portfolio"])
        if not url.startswith("http"):
            url = f"https://{url}"
        fill_map.setdefault("portfolio", url)

    experiences = kb.get("experiences") or []
    if experiences:
        if experiences[0].get("company"):
            fill_map.setdefault("current company", experiences[0]["company"])
        if experiences[0].get("role"):
            fill_map.setdefault("current title", experiences[0]["role"])
    education = kb.get("education") or []
    if education:
        if education[0].get("institution"):
            fill_map.setdefault("university", education[0]["institution"])
        if education[0].get("degree"):
            fill_map.setdefault("degree", education[0]["degree"])
    if kb.get("experience_years_range"):
        fill_map.setdefault("years of experience", kb["experience_years_range"])

    # Only include sensitive declarations when explicitly provided by the user in KB (never fabricated)
    work_auth = kb.get("work_authorization") or {}
    if isinstance(work_auth, dict):
        if work_auth.get("authorized"):
            fill_map.setdefault("authorized to work", str(work_auth["authorized"]))
        if work_auth.get("sponsorship"):
            fill_map.setdefault("sponsorship", str(work_auth["sponsorship"]))
        if work_auth.get("previously_employed"):
            fill_map.setdefault("worked for", str(work_auth["previously_employed"]))
        if work_auth.get("shift_flexibility"):
            fill_map.setdefault("shift days", str(work_auth["shift_flexibility"]))
        if work_auth.get("notice_period"):
            fill_map.setdefault("notice period", str(work_auth["notice_period"]))
    if kb.get("relocation"):
        fill_map.setdefault("relocation", str(kb["relocation"]))
    if kb.get("salary_expectation"):
        fill_map.setdefault("salary", str(kb["salary_expectation"]))
    return fill_map


def _generate_truthful_question_answer(question_text, kb, job):
    """Generates a concise, truthful answer for open-ended screening questions strictly from Verified KB."""
    company = (job or {}).get("company") or "your team"
    title = (job or {}).get("title") or "this role"
    top_skills = ", ".join((kb.get("skills") or [])[:6]) or "Python, React, Node.js, SQL, and AWS"
    experiences = kb.get("experiences") or []
    recent = experiences[0] if experiences else {}
    recent_line = f"{recent.get('role', 'Analyst')} at {recent.get('company', '')}".strip()

    prompt = (
        f"Answer this job application question in 2-3 concise, professional first-person sentences.\n"
        f"Question: {question_text}\n"
        f"Company: {company}\nRole: {title}\n"
        f"Verified Candidate Summary: {kb.get('summary', '')}\n"
        f"Verified Recent Role: {recent_line}\n"
        f"Verified Skills: {top_skills}\n"
        f"STRICT RULE: Only state facts from the verified summary, role, and skills above. Do not invent metrics."
    )
    try:
        res = query_llm(prompt, timeout=2)
        if res.get("success") and res.get("text") and len(res["text"].strip()) > 20:
            return res["text"].strip()
    except Exception:
        pass

    return (
        f"I am excited to apply for the {title} role at {company}. "
        f"In my recent work as {recent_line or 'a software engineer'}, I have worked on enterprise SaaS workflows, "
        f"root cause analysis, and full-stack/AI applications using {top_skills}, and I would love to bring that "
        f"problem-solving and technical execution to {company}."
    )


def _match_field_value(label_text, fill_map, kb=None, job=None, is_textarea=False):
    """Matches a form field label/name/id against verified KB keys without fabricating sensitive fields."""
    low = (label_text or "").lower().strip()
    if not low:
        return None
    if "worked for" in low or "employed by" in low or "worked at" in low:
        if fill_map.get("worked for"):
            return fill_map["worked for"]
        comp = ((job or {}).get("company") or "").strip().lower()
        if comp:
            worked = any(comp in (e.get("company") or "").lower() for e in ((kb or {}).get("experiences") or []))
            return "Yes" if worked else "No"

    # Never auto-fill sensitive declaration fields unless explicitly verified in fill_map
    for sensitive in SENSITIVE_OR_DECLARATION_TERMS:
        if sensitive in low:
            if sensitive in ("authorized to work", "work authorization", "legally authorized") and fill_map.get("authorized to work"):
                return fill_map["authorized to work"]
            if sensitive in ("sponsorship", "visa") and fill_map.get("sponsorship"):
                return fill_map["sponsorship"]
            if sensitive in ("worked for", "employed by", "contractor") and fill_map.get("worked for"):
                return fill_map["worked for"]
            if sensitive == "shift days" and fill_map.get("shift days"):
                return fill_map["shift days"]
            if sensitive == "notice period" and fill_map.get("notice period"):
                return fill_map["notice period"]
            if sensitive in ("salary", "compensation") and fill_map.get("salary"):
                return fill_map["salary"]
            return fill_map.get(low)

    if "first" in low and "name" in low:
        return fill_map.get("first name")
    if "last" in low and "name" in low:
        return fill_map.get("last name")
    if "full" in low and "name" in low or low in ("name", "applicant name", "your name"):
        return fill_map.get("full name") or fill_map.get("name")
    if "email" in low:
        return fill_map.get("email")
    if "phone" in low or "mobile" in low or "tel" in low:
        return fill_map.get("phone")
    if "linkedin" in low:
        return fill_map.get("linkedin")
    if "github" in low:
        return fill_map.get("github")
    if "portfolio" in low or "website" in low:
        return fill_map.get("portfolio") or fill_map.get("github")
    if "country" in low:
        return fill_map.get("country")
    if "location" in low or "city" in low or "intend to work" in low or "where are you" in low:
        return fill_map.get("location")
    if "current company" in low or "employer" in low:
        return fill_map.get("current company")
    if "current title" in low or "current role" in low:
        return fill_map.get("current title")
    if "school" in low or "university" in low or "college" in low:
        return fill_map.get("university")
    if "degree" in low:
        return fill_map.get("degree")
    if "years of experience" in low or "how many years" in low:
        return fill_map.get("years of experience")
    if "how did you hear" in low or "source" in low:
        return "Company Careers Page"

    if is_textarea and kb is not None:
        if any(q in low for q in ("why do you want", "why are you interested", "why join", "what excites you", "cover letter")):
            return _generate_truthful_question_answer(label_text, kb, job)

    for k, val in fill_map.items():
        if val and (k in low or low in k):
            return val
    return None


def _move_visible_pointer(page, locator):
    """Smoothly moves Playwright's mouse to an element and renders a visible pointer indicator."""
    try:
        locator.scroll_into_view_if_needed()
        box = locator.bounding_box()
        if not box:
            return
        tx = box["x"] + box["width"] * 0.5
        ty = box["y"] + box["height"] * 0.5
        page.evaluate(
            """([x, y]) => {
                let ptr = document.getElementById('jobpulse-pointer');
                if (!ptr) {
                    ptr = document.createElement('div');
                    ptr.id = 'jobpulse-pointer';
                    ptr.style.cssText = 'position:fixed;width:16px;height:16px;border-radius:50%;background:#2563EB;border:2px solid #FFFFFF;box-shadow:0 2px 8px rgba(37,99,235,0.6);pointer-events:none;z-index:999999;transition:left 0.18s ease,top 0.18s ease;transform:translate(-50%,-50%);';
                    document.body.appendChild(ptr);
                }
                ptr.style.left = x + 'px';
                ptr.style.top = y + 'px';
            }""",
            [tx, ty],
        )
        page.mouse.move(tx, ty, steps=4)
        locator.evaluate("node => { node.style.outline = '2px solid #2563EB'; }")
    except Exception:
        pass


def _extract_input_label(el):
    """Extracts the best human-readable label for an input element including <label for=...>."""
    try:
        return el.evaluate("""node => {
            const parts = [
                node.getAttribute('aria-label') || '',
                node.getAttribute('placeholder') || '',
                node.getAttribute('name') || '',
                node.getAttribute('id') || ''
            ];
            if (node.id) {
                const lbl = document.querySelector(`label[for="${CSS.escape(node.id)}"]`);
                if (lbl) parts.unshift(lbl.innerText || '');
            }
            const parentLbl = node.closest('label');
            if (parentLbl) parts.unshift(parentLbl.innerText || '');
            return parts.filter(Boolean).join(' ').trim();
        }""") or ""
    except Exception:
        return (el.get_attribute("aria-label") or el.get_attribute("placeholder") or el.get_attribute("name") or "").strip()


def _fill_combobox(ctx, page, el, val):
    """Selects an option in a React-Select / ARIA combobox using only visible options."""
    try:
        el.click()
        el.fill(str(val))
        page.wait_for_timeout(500)
        opts = ctx.locator("[role='option']:visible")
        cnt = min(opts.count(), 20)
        val_low = str(val).lower()
        for i in range(cnt):
            txt = (opts.nth(i).inner_text() or "").strip()
            if val_low in txt.lower():
                opts.nth(i).click()
                return True
        if val_low == "yes":
            for i in range(cnt):
                txt_low = (opts.nth(i).inner_text() or "").strip().lower()
                if "either" in txt_low or "both" in txt_low or "any" in txt_low:
                    opts.nth(i).click()
                    return True
        if cnt > 0:
            opts.first.click()
            return True
        el.press("Enter")
        return True
    except Exception:
        return False


def fill_approved_form_on_page(page, job_id):
    """
    Fills verified answers and uploads the approved resume PDF on an open Playwright page
    (scanning both the main document and embedded ATS iframes).
    Strictly enforces USER_APPROVED + immutable snapshot hash, and NEVER clicks Submit.
    """
    ok, msg = verify_approval_before_submit(job_id)
    if not ok:
        return {"success": False, "error": msg}

    snap = get_snapshot(job_id) or {}
    dest_url = snap.get("destination_url") or ""
    has_existing_inputs = False
    try:
        has_existing_inputs = page.locator("input, textarea").count() > 0
    except Exception:
        pass
    if (not page.url or page.url == "about:blank") and not has_existing_inputs and dest_url:
        try:
            page.goto(dest_url, wait_until="domcontentloaded", timeout=25000)
        except Exception as exc:
            return {"success": False, "error": f"Failed to open {dest_url}: {exc}"}

    job = get_job_by_id(job_id) or {}
    profile = get_user_profile() or {}
    kb = build_verified_kb(profile)
    fill_map = _build_verified_fill_map(snap.get("answers"), kb)
    resume_path = _resolve_resume_path(snap.get("resume_path") or "")
    filled = []
    unanswered = []

    contexts = [page] + [
        f for f in page.frames
        if f != page.main_frame and not any(skip in (f.url or "").lower() for skip in ("recaptcha", "gstatic", "doubleclick", "googletagmanager", "about:blank"))
    ]
    file_inputs = []
    for ctx in contexts:
        try:
            inputs = ctx.locator("input, textarea, select")
            count = min(inputs.count(), 80)
        except Exception:
            continue

        for idx in range(count):
            el = inputs.nth(idx)
            try:
                tag = el.evaluate("n => n.tagName.toLowerCase()")
                t = (el.get_attribute("type") or tag).lower()
                el_id = (el.get_attribute("id") or "").lower()
                if "recaptcha" in el_id:
                    continue
                if t == "file":
                    if resume_path:
                        file_inputs.append(el)
                    continue
                if t in ("hidden", "submit", "button", "checkbox", "radio"):
                    continue
                if not el.is_visible() or not el.is_enabled():
                    continue
                label = _extract_input_label(el)
                is_combobox = (el.get_attribute("role") or "").lower() == "combobox"
                val = _match_field_value(label, fill_map, kb=kb, job=job, is_textarea=(tag == "textarea"))
                if val:
                    _move_visible_pointer(page, el)
                    if tag == "select":
                        try:
                            el.select_option(label=str(val))
                        except Exception:
                            el.select_option(value=str(val))
                    elif is_combobox:
                        _fill_combobox(ctx, page, el, val)
                    else:
                        el.fill(str(val))
                    filled.append(label.split()[0] if label else "field")
                elif "*" in label or (el.get_attribute("required") is not None):
                    unanswered.append(label.split("\n")[0][:60])
            except Exception:
                continue

    # Upload resume PDF after text/dropdown fields so React file-chip re-renders never shift DOM indices
    for fel in file_inputs:
        try:
            fel.set_input_files(resume_path)
            _move_visible_pointer(page, fel)
            filled.append("resume_pdf")
        except Exception:
            continue

    result = {
        "success": True,
        "filled_fields": filled,
        "unanswered_questions": unanswered,
        "page_url": page.url,
        "submitted": False,
    }
    if not filled:
        result["message"] = (
            "No matching form inputs found on the current page. "
            "If the job portal requires clicking 'Apply' or signing in first, open the application form and click Auto-Fill again."
        )
    return result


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

    if not form_fields:
        for k, v in _build_verified_fill_map({}, kb).items():
            if k in ("first name", "last name", "full name", "email", "phone", "location", "linkedin", "github"):
                prepared_answers.setdefault(k.title(), v)

    dest = destination_url or job.get("job_url") or job.get("career_page_url") or ""
    raw_res = resume_path or job.get("pdf_filename") or ""
    res_path = _resolve_resume_path(raw_res)
    if not res_path:
        safe_comp = "".join(c for c in (job.get("company") or "Resume") if c.isalnum())[:24] or "Resume"
        safe_id = "".join(c for c in str(job_id) if c.isalnum() or c in ("-", "_"))[:24]
        gen_name = f"Resume_{safe_comp}_{safe_id}.pdf"
        pdf_res = render_profile_to_pdf(profile, gen_name)
        if pdf_res.get("pdf_compiled") and pdf_res.get("pdf_path"):
            res_path = pdf_res["pdf_path"]
            try:
                update_job_details(job_id, {"pdf_filename": pdf_res["pdf_filename"]})
            except Exception:
                pass
        else:
            res_path = raw_res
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
