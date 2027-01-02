from browser_agent.platform_adapters.base import BasePlatformAdapter
from browser_agent.session_manager import inspect_page_gate


class LinkedInAdapter(BasePlatformAdapter):
    """
    Operates strictly inside the user's visible, manually authenticated browser profile.
    Handles LinkedIn Easy Apply multi-step modals AND External Apply redirects;
    pauses on any authwall/challenge and NEVER clicks Submit application.
    """
    platform_name = "linkedin"

    def can_handle(self, url: str) -> bool:
        return "linkedin.com/jobs" in (url or "").lower()

    def extract_job_details(self, page) -> dict:
        title = page.locator("h1").first.inner_text().strip() if page.locator("h1").count() else "Software Engineer"
        desc = page.locator(".jobs-description__content, main").first.inner_text().strip() if page.locator(".jobs-description__content, main").count() else ""
        return {"title": title, "location": "See Posting", "description": desc[:15000], "job_url": page.url, "ats_provider": "LinkedIn"}

    def inspect_application_form(self, page) -> list:
        fields = []
        inputs = page.locator(".jobs-easy-apply-modal input, .jobs-easy-apply-modal select, .jobs-easy-apply-modal textarea")
        for idx in range(min(inputs.count(), 40)):
            el = inputs.nth(idx)
            t = (el.get_attribute("type") or "text").lower()
            if t in ("hidden", "submit", "button"):
                continue
            name = el.get_attribute("name") or el.get_attribute("id") or f"li_field_{idx}"
            label = el.get_attribute("aria-label") or el.get_attribute("placeholder") or name
            fields.append({"name": name, "label": label, "type": t, "required": el.get_attribute("required") is not None})
        return fields

    def handle_application(self, page, fill_scope_fn):
        """
        Handles LinkedIn's two distinct application flows:
        1. Easy Apply modal: clicks Easy Apply, fills each step, clicks Next/Review, and STOPS before Submit.
        2. External Apply: clicks Apply to open the company's ATS portal (new tab or redirect), then delegates to fill_scope_fn.
        Returns a result dict or {"handoff_page": external_page} if redirected to an external portal.
        """
        try:
            page.wait_for_timeout(800)
        except Exception:
            pass

        # 1. Check if LinkedIn Easy Apply modal is already open
        modal = page.locator(".jobs-easy-apply-modal, div[role='dialog'].artdeco-modal")
        easy_btn = page.locator(
            "button.jobs-apply-button:has-text('Easy Apply'):visible, "
            "button[aria-label*='Easy Apply']:visible, "
            "button.artdeco-button:has-text('Easy Apply'):visible"
        ).first

        if modal.count() == 0 or not modal.first.is_visible():
            try:
                if easy_btn.count() > 0 and easy_btn.is_visible():
                    easy_btn.click(timeout=5000)
                    page.wait_for_timeout(1200)
            except Exception:
                pass

        # Check if clicking Easy Apply triggered a full login wall
        try:
            gate = inspect_page_gate(url=page.url or "", title=page.title() or "")
            if gate.get("blocked"):
                return {"success": False, "gate": gate, "error": gate.get("action_required"), "page_url": page.url, "submitted": False}
            if page.locator("form.login__form, input#username[name='session_key']").count() > 0 and modal.locator("input[type='file'], button:has-text('Next'), button:has-text('Submit application')").count() == 0:
                return {
                    "success": False,
                    "gate": {"blocked": True, "gate_type": "login_required", "action_required": "Please sign in to LinkedIn in the visible Chrome window, then click Auto-Fill again."},
                    "error": "Please sign in to LinkedIn in the visible Chrome window, then click Auto-Fill again.",
                    "page_url": page.url,
                    "submitted": False,
                }
        except Exception:
            pass

        # 2. Easy Apply multi-step modal flow (NEVER clicks Submit application)
        modal = page.locator(".jobs-easy-apply-modal")
        if modal.count() > 0 and modal.first.is_visible():
            total_filled = []
            total_unanswered = []
            for _step in range(6):
                filled, unanswered = fill_scope_fn(modal.first)
                total_filled.extend(filled)
                total_unanswered.extend(unanswered)

                # Stop immediately if Submit application is visible (human clicks Submit)
                submit_btn = modal.locator("button:has-text('Submit application'), button[aria-label*='Submit application']")
                if submit_btn.count() > 0 and submit_btn.first.is_visible():
                    break

                next_btn = modal.locator(
                    "button[aria-label*='Continue to next step'], "
                    "button[aria-label*='Review your application'], "
                    "button:has-text('Next'), button:has-text('Review')"
                )
                if next_btn.count() > 0 and next_btn.first.is_visible() and next_btn.first.is_enabled():
                    try:
                        next_btn.first.click(timeout=4000)
                        page.wait_for_timeout(900)
                    except Exception:
                        break
                else:
                    break

            return {
                "success": True,
                "platform": "linkedin_easy_apply",
                "filled_fields": total_filled,
                "unanswered_questions": total_unanswered,
                "page_url": page.url,
                "submitted": False,
                "message": "Easy Apply steps prepared. Review all answers and click 'Submit application' yourself.",
            }

        # 0. Detect if LinkedIn redirected to homepage/feed instead of a job page (usually means not signed in)
        cur_url = (page.url or "").lower().rstrip("/")
        if cur_url in ("https://www.linkedin.com", "https://in.linkedin.com", "https://www.linkedin.com/feed"):
            return {
                "success": False,
                "gate": {"blocked": True, "gate_type": "login_required", "action_required": "LinkedIn redirected to home/login. Please sign in to LinkedIn in Chrome, then click Auto-Fill again."},
                "error": "LinkedIn redirected to home/login. Please sign in to LinkedIn in Chrome, then click Auto-Fill again.",
                "page_url": page.url,
                "submitted": False,
            }

        # 3. External Apply button flow (opens company career portal in new tab or current tab)
        ext_btn = page.locator(
            "button.jobs-apply-button:visible, "
            "a.jobs-apply-button:visible, "
            "button[aria-label*='Apply on company website']:visible, "
            "a[aria-label*='Apply on company website']:visible, "
            "a.apply-button:visible, "
            "button.apply-button:visible, "
            "a[data-tracking-control-name*='apply']:visible, "
            "button[data-tracking-control-name*='apply']:visible, "
            "main button:has-text('Apply'):visible, "
            "main a:has-text('Apply'):visible"
        ).first
        if ext_btn.count() > 0:
            ext_href = None
            try:
                ext_href = ext_btn.get_attribute("href")
            except Exception:
                pass
            try:
                with page.context.expect_page(timeout=15000) as new_pg_info:
                    ext_btn.click(timeout=8000, force=True)
                ext_page = new_pg_info.value
                ext_page.wait_for_load_state("domcontentloaded", timeout=45000)
                ext_page.wait_for_timeout(1500)
                try:
                    ext_page.bring_to_front()
                except Exception:
                    pass
                return {"handoff_page": ext_page}
            except Exception:
                # May have triggered a "Continue" interstitial or navigated in the same tab
                page.wait_for_timeout(1200)
                cont_btn = page.locator("div[role='dialog'] button:has-text('Continue'):visible, div[role='dialog'] a:has-text('Continue'):visible").first
                if cont_btn.count() > 0:
                    try:
                        with page.context.expect_page(timeout=15000) as new_pg_info2:
                            cont_btn.click(timeout=8000, force=True)
                        ext_page2 = new_pg_info2.value
                        ext_page2.wait_for_load_state("domcontentloaded", timeout=45000)
                        ext_page2.wait_for_timeout(1500)
                        return {"handoff_page": ext_page2}
                    except Exception:
                        pass
                if "linkedin.com/jobs" not in (page.url or "").lower():
                    return {"handoff_page": page}
                if ext_href and ext_href.startswith("http") and "linkedin.com/jobs" not in ext_href.lower():
                    try:
                        page.goto(ext_href, wait_until="domcontentloaded", timeout=60000)
                        return {"handoff_page": page}
                    except Exception:
                        pass

        return {
            "success": False,
            "error": "Could not open LinkedIn Easy Apply or External Apply. Make sure you are signed in to LinkedIn in Chrome and the job is still open.",
            "page_url": page.url,
            "submitted": False,
        }
