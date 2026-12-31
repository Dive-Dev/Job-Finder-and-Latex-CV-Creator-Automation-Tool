from browser_agent.platform_adapters.base import BasePlatformAdapter


class LinkedInAdapter(BasePlatformAdapter):
    """
    Operates strictly inside the user's visible, manually authenticated browser profile.
    Supports Easy Apply inspection only; pauses on any authwall/challenge and never auto-submits.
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
