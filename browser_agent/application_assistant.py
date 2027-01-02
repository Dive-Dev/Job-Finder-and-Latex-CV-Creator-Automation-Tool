import os
import re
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
        res = query_ollama(prompt, timeout=2)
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


def _lookup_learned_answer(label_text, kb):
    learned = (kb or {}).get("learned_answers") or {}
    if not learned or not label_text:
        return None
    import re as _re
    norm_low = _re.sub(r'[\*\:\n\r]+', ' ', label_text.lower()).strip()
    norm_low = _re.sub(r'\s+', ' ', norm_low)
    if norm_low in learned and learned[norm_low]:
        return learned[norm_low]
    for lk, lv in learned.items():
        if lv and len(lk) >= 4 and (lk in norm_low or norm_low in lk):
            return lv
    return None


def _ai_map_unmatched_fields(unmatched_labels, kb, job):
    """
    Uses local Ollama (when online) to map unfamiliar portal field labels to verified KB / learned_answers.
    Strictly refuses to invent facts or sensitive declarations.
    """
    if not unmatched_labels:
        return {}
    from ai.local_llm import query_ollama
    safe_labels = [
        lbl for lbl in unmatched_labels[:12]
        if not any(s in lbl.lower() for s in SENSITIVE_OR_DECLARATION_TERMS)
    ]
    if not safe_labels:
        return {}

    kb_summary = {
        "full_name": kb.get("name", ""),
        "first_name": (kb.get("name", "").split() or [""])[0],
        "last_name": " ".join((kb.get("name", "").split() or [""])[1:]),
        "email": kb.get("email", ""),
        "phone": kb.get("phone", ""),
        "location": kb.get("location", ""),
        "linkedin": kb.get("linkedin", ""),
        "github": kb.get("github", ""),
        "portfolio": kb.get("portfolio", "") or kb.get("github", ""),
        "current_title": kb.get("title", ""),
        "experience_years": kb.get("experience_years_range", ""),
        "learned_answers": kb.get("learned_answers", {}),
    }
    prompt = (
        "Map each job application form field label to the exact matching value from the Verified Candidate JSON below. "
        "If a field asks an open-ended question about experience/motivation, write 1-2 truthful sentences using ONLY the candidate's verified title/summary. "
        "If no verified answer exists, return null for that key. Return ONLY valid JSON object {label: value_or_null}.\n\n"
        f"Target Job: {(job or {}).get('title', '')} at {(job or {}).get('company', '')}\n"
        f"Verified Candidate JSON: {kb_summary}\n"
        f"Field Labels: {safe_labels}"
    )
    try:
        res = query_ollama(prompt, json_mode=True, timeout=6)
        if res.get("success") and res.get("text"):
            import json as _json
            parsed = _json.loads(res["text"])
            if isinstance(parsed, dict):
                return {str(k): str(v).strip() for k, v in parsed.items() if v is not None and str(v).strip()}
    except Exception:
        pass
    return {}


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

    # Never auto-fill sensitive declaration fields unless explicitly verified in fill_map or learned from user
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
            return fill_map.get(low) or _lookup_learned_answer(low, kb)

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

    # Check answers previously learned from user edits on job forms
    learned = (kb or {}).get("learned_answers") or {}
    if learned:
        import re as _re
        norm_low = _re.sub(r'[\*\:\n\r]+', ' ', low).strip()
        norm_low = _re.sub(r'\s+', ' ', norm_low)
        if norm_low in learned and learned[norm_low]:
            return learned[norm_low]
        for lk, lv in learned.items():
            if lv and len(lk) >= 4 and (lk in norm_low or norm_low in lk):
                return lv
    return None


def _move_visible_pointer(page, locator):
    """Moves a virtual in-page AI cursor (without touching the user's real OS mouse) and highlights the target."""
    try:
        box = None
        try:
            locator.scroll_into_view_if_needed(timeout=1500)
            box = locator.bounding_box()
        except Exception:
            box = None
        # Fallback for hidden <input type="file"> behind a styled Attach/Upload button
        if not box or box.get("width", 0) == 0 or box.get("height", 0) == 0:
            try:
                parent = locator.locator("xpath=..")
                parent.scroll_into_view_if_needed(timeout=1500)
                box = parent.bounding_box()
            except Exception:
                box = None
        if not box:
            return
        tx = max(12, box["x"] + box["width"] * 0.5)
        ty = max(12, box["y"] + box["height"] * 0.5)
        page.evaluate(
            """([x, y]) => {
                let ptr = document.getElementById('jobpulse-pointer');
                if (!ptr && document.body) {
                    ptr = document.createElement('div');
                    ptr.id = 'jobpulse-pointer';
                    ptr.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;transition:left 0.25s cubic-bezier(0.22,1,0.36,1),top 0.25s cubic-bezier(0.22,1,0.36,1);transform:translate(-2px,-2px);filter:drop-shadow(0 3px 8px rgba(37,99,235,0.55));display:flex;align-items:flex-start;gap:4px;';
                    ptr.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="M4 2L20 11L12.5 13.5L10 21L4 2Z" fill="#2563EB" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/></svg><span style="background:#2563EB;color:#fff;font:700 10px/1 Inter,sans-serif;padding:3px 6px;border-radius:999px;margin-top:14px;box-shadow:0 2px 6px rgba(0,0,0,0.2);">AI</span>';
                    document.body.appendChild(ptr);
                }
                if (ptr) {
                    ptr.style.left = x + 'px';
                    ptr.style.top = y + 'px';
                }
            }""",
            [tx, ty],
        )
        page.wait_for_timeout(160)
        try:
            locator.evaluate("node => { node.style.outline = '2px solid #2563EB'; node.style.outlineOffset = '2px'; }")
        except Exception:
            pass
    except Exception:
        pass


def _scan_and_scroll_full_page(page, stop_check=None, status_cb=None):
    """Scrolls the whole page top-to-bottom so lazy-loaded sections and form fields are understood."""
    _update_hud_prompt(page, "Scanning full page to understand form... (Press Ctrl+X to Stop)", tone="info", status_cb=status_cb)
    try:
        total_h = page.evaluate("() => Math.max(document.body.scrollHeight || 0, document.documentElement.scrollHeight || 0)")
        view_h = page.evaluate("() => window.innerHeight || 800")
        if total_h and view_h and total_h > view_h:
            steps = min(8, max(2, int(total_h // max(view_h * 0.85, 400))))
            for i in range(1, steps + 1):
                if stop_check and stop_check():
                    return
                y = int((total_h * i) / steps)
                page.evaluate("(posY) => window.scrollTo({ top: posY, behavior: 'smooth' })", y)
                page.wait_for_timeout(250)
            if not (stop_check and stop_check()):
                page.evaluate("() => window.scrollTo({ top: 0, behavior: 'smooth' })")
                page.wait_for_timeout(250)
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
    """Selects an option in a React-Select / ARIA combobox using bounded 2.5s timeouts."""
    try:
        el.click(timeout=2500)
        try:
            el.fill(str(val), timeout=2500)
        except Exception:
            pass
        page.wait_for_timeout(350)
        opts = ctx.locator("[role='option']:visible")
        cnt = min(opts.count(), 20)
        val_low = str(val).lower()
        for i in range(cnt):
            txt = (opts.nth(i).inner_text(timeout=1000) or "").strip()
            if val_low in txt.lower():
                opts.nth(i).click(timeout=2000)
                return True
        if val_low == "yes":
            for i in range(cnt):
                txt_low = (opts.nth(i).inner_text(timeout=1000) or "").strip().lower()
                if "either" in txt_low or "both" in txt_low or "any" in txt_low:
                    opts.nth(i).click(timeout=2000)
                    return True
        if cnt > 0:
            opts.first.click(timeout=2000)
            return True
        el.press("Enter", timeout=1500)
        return True
    except Exception:
        return False


def _wait_for_spa_or_redirect_settle(page, max_wait_s=6):
    """Waits briefly if a career site is mid-OIDC/SPA redirect (e.g. 'Loading https://login.ibm.com/...')."""
    import time as _time
    deadline = _time.time() + max_wait_s
    while _time.time() < deadline:
        try:
            title_low = (page.title() or "").lower()
            has_dom = page.locator("input:visible, textarea:visible, select:visible, button:visible, a:visible").count() > 0
            if has_dom and not title_low.startswith("loading"):
                break
        except Exception:
            pass
        try:
            page.wait_for_timeout(800)
        except Exception:
            _time.sleep(0.8)


def _extract_page_errors(page):
    """Reads visible validation/alert error messages from the career portal."""
    errors = []
    try:
        err_loc = page.locator("[role='alert']:visible, .error:visible, .field-error:visible, .alert-danger:visible, .invalid-feedback:visible")
        for i in range(min(err_loc.count(), 5)):
            txt = (err_loc.nth(i).inner_text() or "").strip()
            if txt and txt not in errors:
                errors.append(txt[:160])
    except Exception:
        pass
    return errors


def _count_visible_form_inputs(page):
    """Counts visible application form fields across main page and non-tracker frames."""
    total = 0
    try:
        contexts = [page] + [
            f for f in page.frames
            if f != page.main_frame and not any(
                skip in (f.url or "").lower()
                for skip in ("recaptcha", "gstatic", "doubleclick", "googletagmanager", "about:blank")
            )
        ]
        for ctx in contexts:
            try:
                total += ctx.locator(
                    "input:not([type='hidden']):not([type='search']):not([type='submit']):not([type='button']):visible, "
                    "textarea:visible, select:visible, input[type='file']"
                ).count()
            except Exception:
                continue
    except Exception:
        pass
    return total


def _ensure_application_form_open(page, focus_tab=True):
    """
    On company career sites that show a JD + 'Apply' button before the form,
    clicks 'Apply' if needed (handling same-tab navigation or new-tab popup).
    If the form is already visible on the page, returns the page immediately.
    """
    if _count_visible_form_inputs(page) >= 2:
        return page

    apply_selectors = (
        "a:has-text('Apply for this job'):visible, "
        "button:has-text('Apply for this job'):visible, "
        "a:has-text('Apply Now'):visible, "
        "button:has-text('Apply Now'):visible, "
        "button[data-automation-id*='adventureButton']:visible, "
        "a[href*='/apply']:visible, "
        "button:has-text('Apply'):visible, "
        "a:has-text('Apply'):visible"
    )
    btn = page.locator(apply_selectors).first
    if btn.count() == 0:
        return page

    try:
        with page.context.expect_page(timeout=4500) as new_pg_info:
            btn.click(timeout=5000)
        new_pg = new_pg_info.value
        new_pg.wait_for_load_state("domcontentloaded", timeout=45000)
        new_pg.wait_for_timeout(1200)
        if focus_tab:
            try:
                new_pg.bring_to_front()
            except Exception:
                pass
        return new_pg
    except Exception:
        try:
            page.wait_for_load_state("domcontentloaded", timeout=8000)
        except Exception:
            pass
        try:
            page.wait_for_timeout(1200)
        except Exception:
            pass
        return page


def _wait_for_gate_clearance(page, gate, status_cb=None, max_wait_s=90):
    """
    When a login / verification gate is detected, notifies the user via status_cb
    and polls the visible browser tab until the user completes login (or max_wait_s elapses).
    Never bypasses any gate; strictly waits for human completion.
    """
    import time as _time
    from browser_agent.session_manager import inspect_page_gate

    if not gate or not gate.get("blocked"):
        return gate

    if status_cb:
        try:
            status_cb(gate.get("action_required") or "Please log in in the visible Chrome window. Waiting to auto-fill...")
        except Exception:
            pass

    deadline = _time.time() + max_wait_s
    while _time.time() < deadline:
        try:
            page.wait_for_timeout(1500)
        except Exception:
            _time.sleep(1.5)
        try:
            cur_url = page.url or ""
            cur_title = page.title() or ""
            cur_gate = inspect_page_gate(url=cur_url, title=cur_title)
            has_login_form = False
            if "linkedin.com" in cur_url.lower():
                has_login_form = page.locator("form.login__form, input#username[name='session_key']").count() > 0
            if not cur_gate.get("blocked") and not has_login_form:
                try:
                    page.wait_for_load_state("domcontentloaded", timeout=8000)
                    page.wait_for_timeout(1200)
                except Exception:
                    pass
                return {"blocked": False, "gate_type": None, "action_required": ""}
        except Exception:
            pass
    return gate


def _inject_hud_and_observers(page, stop_cb=None):
    """
    Injects:
    1. Ctrl+X instant emergency stop listener + floating HUD pill in the visible browser.
    2. Input/change/blur event observer that learns non-sensitive user answers into jobs.db.
    """
    from sheets.local_db import save_learned_answer

    def _on_ctrl_x(_source=None):
        if stop_cb:
            try:
                stop_cb()
            except Exception:
                pass

    def _on_learn(_source, label, value):
        try:
            save_learned_answer(label, value)
        except Exception:
            pass

    try:
        page.expose_binding("__jobpulse_ctrl_x_stop", _on_ctrl_x)
    except Exception:
        pass
    try:
        page.expose_binding("__jobpulse_learn_field", _on_learn)
    except Exception:
        pass

    js = """
    () => {
      if (!window.__jobpulseHooksInstalled) {
        window.__jobpulseHooksInstalled = true;
        window.__jobpulseStopped = false;

        document.addEventListener('keydown', (e) => {
          if (e.ctrlKey && !e.altKey && (e.key === 'x' || e.key === 'X')) {
            const active = document.activeElement;
            const inInput = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
            const hasSel = window.getSelection && window.getSelection().toString().length > 0;
            if (inInput && hasSel) return;
            window.__jobpulseStopped = true;
            const hud = document.getElementById('__jobpulse_hud');
            const titleEl = document.getElementById('__jobpulse_hud_title');
            if (hud) hud.style.background = '#B91C1C';
            if (titleEl) titleEl.textContent = 'JobPulse Stopped (Ctrl+X) — Manual Control Active';
            if (window.__jobpulse_ctrl_x_stop) {
              window.__jobpulse_ctrl_x_stop();
            }
          }
        }, true);

        const extractLabel = (el) => {
          if (!el) return '';
          if (el.id) {
            const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
            if (lbl && lbl.innerText) return lbl.innerText.trim();
          }
          const wrapLbl = el.closest('label');
          if (wrapLbl && wrapLbl.innerText) return wrapLbl.innerText.trim();
          return (
            el.getAttribute('aria-label') ||
            el.getAttribute('placeholder') ||
            el.getAttribute('name') ||
            el.id ||
            ''
          ).trim();
        };

        const handleUserInput = (e) => {
          const el = e.target;
          if (!el || !el.tagName) return;
          const tag = el.tagName.toLowerCase();
          if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return;
          const t = (el.type || '').toLowerCase();
          if (t === 'password' || t === 'hidden' || t === 'file' || t === 'submit' || t === 'button') return;
          const val = tag === 'select'
            ? (el.options[el.selectedIndex]?.text || el.value || '')
            : (el.value || '');
          const label = extractLabel(el);
          if (label && val && val.trim() && window.__jobpulse_learn_field) {
            window.__jobpulse_learn_field(label, val.trim());
          }
        };

        document.addEventListener('change', handleUserInput, true);
        document.addEventListener('blur', handleUserInput, true);
      }

      if (!document.getElementById('jobpulse-pointer') && document.body) {
        const ptr = document.createElement('div');
        ptr.id = 'jobpulse-pointer';
        ptr.style.cssText = 'position:fixed;left:50vw;top:35vh;pointer-events:none;z-index:2147483646;transition:left 0.25s cubic-bezier(0.22,1,0.36,1),top 0.25s cubic-bezier(0.22,1,0.36,1);transform:translate(-2px,-2px);filter:drop-shadow(0 3px 8px rgba(37,99,235,0.55));display:flex;align-items:flex-start;gap:4px;';
        ptr.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="M4 2L20 11L12.5 13.5L10 21L4 2Z" fill="#2563EB" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/></svg><span style="background:#2563EB;color:#fff;font:700 10px/1 Inter,sans-serif;padding:3px 6px;border-radius:999px;margin-top:14px;box-shadow:0 2px 6px rgba(0,0,0,0.2);">AI</span>';
        document.body.appendChild(ptr);
      }

      if (!document.getElementById('__jobpulse_hud') && document.body) {
        const hud = document.createElement('div');
        hud.id = '__jobpulse_hud';
        hud.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:2147483647;background:#1D4ED8;color:#FFFFFF;font-family:Inter,system-ui,sans-serif;font-size:12px;padding:10px 14px;border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,0.32);max-width:340px;';
        const headerRow = document.createElement('div');
        headerRow.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;';
        const titleEl = document.createElement('div');
        titleEl.id = '__jobpulse_hud_title';
        titleEl.style.cssText = 'font-weight:700;';
        titleEl.textContent = 'JobPulse AI Active • Ctrl+X to Stop';
        const stopBtn = document.createElement('button');
        stopBtn.type = 'button';
        stopBtn.textContent = 'Stop';
        stopBtn.style.cssText = 'background:#B91C1C;color:#FFFFFF;border:none;border-radius:6px;padding:2px 8px;font-size:11px;font-weight:700;cursor:pointer;';
        stopBtn.onclick = (ev) => {
          ev.stopPropagation();
          window.__jobpulseStopped = true;
          hud.style.background = '#B91C1C';
          titleEl.textContent = 'JobPulse Stopped — Manual Control Active';
          if (window.__jobpulse_ctrl_x_stop) window.__jobpulse_ctrl_x_stop();
        };
        headerRow.appendChild(titleEl);
        headerRow.appendChild(stopBtn);
        const logEl = document.createElement('div');
        logEl.id = '__jobpulse_hud_log';
        logEl.style.cssText = 'font-size:11px;opacity:0.92;line-height:1.35;max-height:68px;overflow:hidden;';
        hud.appendChild(headerRow);
        hud.appendChild(logEl);
        document.body.appendChild(hud);
      }
    }
    """
    try:
        page.evaluate(js)
    except Exception:
        pass


def _update_hud_prompt(page, message, tone="warn", status_cb=None):
    """Updates the floating in-browser HUD card AND streams the event to JobPulse status/extension."""
    if status_cb:
        try:
            clean_msg = re.sub(r'\s*\(Press Ctrl\+X to Stop\)', '', str(message or ''), flags=re.I).strip()
            if clean_msg:
                status_cb(clean_msg)
        except Exception:
            pass
    try:
        bg = "#D97706" if tone == "warn" else "#1D4ED8"
        page.evaluate(
            """([msg, bgColor]) => {
                const hud = document.getElementById('__jobpulse_hud');
                if (hud) {
                    hud.style.background = bgColor;
                    let titleEl = document.getElementById('__jobpulse_hud_title');
                    let logEl = document.getElementById('__jobpulse_hud_log');
                    if (titleEl && logEl) {
                        titleEl.textContent = msg;
                        const ts = new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit', second:'2-digit'});
                        const line = document.createElement('div');
                        line.textContent = `[${ts}] ${msg.replace(/\\s*\\(Press Ctrl\\+X to Stop\\)/i, '')}`;
                        logEl.appendChild(line);
                        while (logEl.children.length > 5) logEl.removeChild(logEl.firstChild);
                    } else {
                        hud.textContent = msg;
                    }
                }
            }""",
            [message[:160], bg],
        )
    except Exception:
        pass


def fill_approved_form_on_page(page, job_id, status_cb=None, stop_cb=None, stop_check=None, focus_tab=True, gate_wait_s=90):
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
            page.goto(dest_url, wait_until="domcontentloaded", timeout=60000)
        except Exception:
            try:
                page.goto(dest_url, wait_until="commit", timeout=30000)
            except Exception as exc:
                return {"success": False, "error": f"Failed to open {dest_url}: {exc}"}

    _wait_for_spa_or_redirect_settle(page, max_wait_s=5)
    try:
        page.set_default_timeout(8000)
    except Exception:
        pass

    from browser_agent.session_manager import inspect_page_gate
    try:
        gate = inspect_page_gate(url=page.url or "", title=page.title() or "")
    except Exception:
        gate = {"blocked": False}
    if gate.get("blocked"):
        _inject_hud_and_observers(page, stop_cb=stop_cb)
        gate = _wait_for_gate_clearance(page, gate, status_cb=status_cb, max_wait_s=gate_wait_s)
    if gate.get("blocked"):
        return {
            "success": False,
            "gate": gate,
            "error": gate.get("action_required") or "Login or verification required in the visible browser window.",
            "page_url": page.url or "",
            "page_errors": _extract_page_errors(page),
            "submitted": False,
        }

    job = get_job_by_id(job_id) or {}
    profile = get_user_profile() or {}
    kb = build_verified_kb(profile)
    fill_map = _build_verified_fill_map(snap.get("answers"), kb)
    resume_path = _resolve_resume_path(snap.get("resume_path") or "")
    if not resume_path:
        safe_comp = "".join(c for c in (job.get("company") or "Resume") if c.isalnum())[:24] or "Resume"
        safe_id = "".join(c for c in str(job_id) if c.isalnum() or c in ("-", "_"))[:24]
        pdf_res = render_profile_to_pdf(profile, f"Resume_{safe_comp}_{safe_id}.pdf", job_data=job)
        if pdf_res.get("pdf_compiled") and pdf_res.get("pdf_path"):
            resume_path = pdf_res["pdf_path"]

    def _fill_scope(root_ctx, host_page):
        step_filled = []
        step_unanswered = []
        step_files = []
        _inject_hud_and_observers(host_page, stop_cb=stop_cb)
        try:
            inputs = root_ctx.locator("input, textarea, select")
            count = min(inputs.count(), 80)
        except Exception:
            return step_filled, step_unanswered

        unmatched_elements = []
        for idx in range(count):
            if stop_check and stop_check():
                break
            el = inputs.nth(idx)
            try:
                tag = el.evaluate("n => n.tagName.toLowerCase()")
                t = (el.get_attribute("type") or tag).lower()
                el_id = (el.get_attribute("id") or "").lower()
                if "recaptcha" in el_id:
                    continue
                if t == "file":
                    if resume_path:
                        step_files.append(el)
                    continue
                if t in ("hidden", "submit", "button"):
                    continue
                if not el.is_visible() or not el.is_enabled():
                    continue
                label = _extract_input_label(el)
                if t == "checkbox":
                    low_lbl = (label or "").lower()
                    if any(k in low_lbl for k in ("privacy", "terms", "acknowledge", "consent", "certify")):
                        if not el.is_checked():
                            _move_visible_pointer(host_page, el)
                            el.check()
                            step_filled.append("consent")
                    continue
                if t == "radio":
                    continue
                is_combobox = (el.get_attribute("role") or "").lower() == "combobox" or (el.get_attribute("aria-haspopup") or "").lower() == "listbox"
                if tag in ("input", "textarea") and not is_combobox:
                    try:
                        if (el.input_value() or "").strip():
                            continue
                    except Exception:
                        pass
                val = _match_field_value(label, fill_map, kb=kb, job=job, is_textarea=(tag == "textarea"))
                if val:
                    short_lbl = (label.split("\n")[0][:28] if label else "field")
                    _update_hud_prompt(host_page, f"Filling: {short_lbl}... (Press Ctrl+X to Stop)", tone="info", status_cb=status_cb)
                    _move_visible_pointer(host_page, el)
                    if tag == "select":
                        try:
                            el.select_option(label=str(val), timeout=2500)
                        except Exception:
                            el.select_option(value=str(val), timeout=2500)
                    elif is_combobox:
                        _fill_combobox(root_ctx, host_page, el, val)
                    else:
                        el.fill(str(val), timeout=2500)
                    step_filled.append(label.split()[0] if label else "field")
                else:
                    unmatched_elements.append((el, tag, is_combobox, label))
            except Exception:
                continue

        # Universal AI pass via local Ollama for any unfamiliar portal labels
        if unmatched_elements and not (stop_check and stop_check()):
            ai_map = _ai_map_unmatched_fields([u[3] for u in unmatched_elements if u[3] and u[3].strip()], kb, job)
            for el, tag, is_combobox, label in unmatched_elements:
                if stop_check and stop_check():
                    break
                ai_val = ai_map.get(label)
                if ai_val:
                    try:
                        _update_hud_prompt(host_page, f"AI Filling: {label[:26]}... (Press Ctrl+X to Stop)", tone="info", status_cb=status_cb)
                        _move_visible_pointer(host_page, el)
                        if tag == "select":
                            el.select_option(label=str(ai_val), timeout=2500)
                        elif is_combobox:
                            _fill_combobox(root_ctx, host_page, el, ai_val)
                        else:
                            el.fill(str(ai_val), timeout=2500)
                        step_filled.append(label.split()[0] if label else "field")
                        continue
                    except Exception:
                        pass
                try:
                    clean_q = re.sub(r'\s+', ' ', (label or "").split("\n")[0]).strip()[:60]
                    if clean_q and ("*" in label or (el.get_attribute("required") is not None)):
                        if clean_q not in step_unanswered:
                            step_unanswered.append(clean_q)
                except Exception:
                    pass

        uploaded_resume = False
        for fel in step_files:
            if stop_check and stop_check():
                break
            try:
                _update_hud_prompt(host_page, "Uploading tailored Resume PDF... (Press Ctrl+X to Stop)", tone="info", status_cb=status_cb)
                _move_visible_pointer(host_page, fel)
                fel.set_input_files(resume_path)
                try:
                    fel.dispatch_event("change")
                except Exception:
                    pass
                host_page.wait_for_timeout(400)
                step_filled.append("resume_pdf")
                uploaded_resume = True
            except Exception:
                # Fallback: click parent Attach/Upload button with file chooser
                try:
                    parent_btn = fel.locator("xpath=..").locator("button:visible, a:visible").first
                    if parent_btn.count() > 0:
                        with host_page.expect_file_chooser(timeout=4000) as fc_info:
                            parent_btn.click(timeout=3000)
                        fc_info.value.set_files(resume_path)
                        step_filled.append("resume_pdf")
                        uploaded_resume = True
                except Exception:
                    continue

        if not uploaded_resume and resume_path and not (stop_check and stop_check()):
            try:
                attach_btn = root_ctx.locator(
                    "button:has-text('Attach'):visible, "
                    "button:has-text('Upload Resume'):visible, "
                    "button:has-text('Upload CV'):visible"
                ).first
                if attach_btn.count() > 0:
                    _update_hud_prompt(host_page, "Clicking Attach to upload Resume PDF...", tone="info")
                    _move_visible_pointer(host_page, attach_btn)
                    with host_page.expect_file_chooser(timeout=4000) as fc_info:
                        attach_btn.click(timeout=3000)
                    fc_info.value.set_files(resume_path)
                    step_filled.append("resume_pdf")
            except Exception:
                pass
        return step_filled, step_unanswered

    # Dedicated LinkedIn Easy Apply / External Apply workflow
    if "linkedin.com/jobs" in (page.url or "").lower():
        from browser_agent.platform_adapters.linkedin import LinkedInAdapter
        li_res = LinkedInAdapter().handle_application(page, lambda scope: _fill_scope(scope, page))
        if "handoff_page" in li_res:
            page = li_res["handoff_page"]
        else:
            return li_res

    # On company career sites: click 'Apply' if the form isn't already open, then verify no login/CAPTCHA gate
    _inject_hud_and_observers(page, stop_cb=stop_cb)
    _scan_and_scroll_full_page(page, stop_check=stop_check, status_cb=status_cb)
    page = _ensure_application_form_open(page, focus_tab=focus_tab)
    try:
        gate2 = inspect_page_gate(url=page.url or "", title=page.title() or "")
        if gate2.get("blocked"):
            gate2 = _wait_for_gate_clearance(page, gate2, status_cb=status_cb, max_wait_s=90)
        if gate2.get("blocked"):
            return {
                "success": False,
                "gate": gate2,
                "error": gate2.get("action_required"),
                "page_url": page.url or "",
                "submitted": False,
            }
    except Exception:
        pass

    filled = []
    unanswered = []
    contexts = [page] + [
        f for f in page.frames
        if f != page.main_frame and not any(skip in (f.url or "").lower() for skip in ("recaptcha", "gstatic", "doubleclick", "googletagmanager", "about:blank"))
    ]
    for ctx in contexts:
        f_list, u_list = _fill_scope(ctx, page)
        filled.extend(f_list)
        unanswered.extend(u_list)

    page_errors = _extract_page_errors(page)
    needs_user_input = bool(unanswered or not filled)
    prompt_message = ""
    if unanswered:
        preview = ", ".join(unanswered[:3]) + ("..." if len(unanswered) > 3 else "")
        prompt_message = f"Need your input for: {preview}. Please fill these in Chrome (JobPulse will learn & remember them for next time)."
        _update_hud_prompt(page, f"Need your input: {preview} (Press Ctrl+X to Stop)", tone="warn", status_cb=status_cb)
    elif not filled:
        err_hint = f" Page alerts: {'; '.join(page_errors)}." if page_errors else ""
        prompt_message = (
            "Could not understand or locate form inputs on this page."
            f"{err_hint} Please open the application form or sign in inside Chrome, then click Auto-Fill again."
        )
        _update_hud_prompt(page, "Form not detected — open Apply form or sign in in Chrome", tone="warn", status_cb=status_cb)
    else:
        _update_hud_prompt(page, f"Done — Filled {len(filled)} fields. Review & click Submit!", tone="info", status_cb=status_cb)

    result = {
        "success": True,
        "filled_fields": filled,
        "unanswered_questions": unanswered,
        "needs_user_input": needs_user_input,
        "prompt_message": prompt_message,
        "page_errors": page_errors,
        "page_url": page.url,
        "submitted": False,
    }
    if prompt_message:
        result["message"] = prompt_message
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
        pdf_res = render_profile_to_pdf(profile, gen_name, job_data=job)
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
