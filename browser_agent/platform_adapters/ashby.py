from browser_agent.platform_adapters.base import BasePlatformAdapter


class AshbyAdapter(BasePlatformAdapter):
    platform_name = "ashby"

    def can_handle(self, url: str) -> bool:
        return "ashbyhq.com" in (url or "").lower()

    def extract_job_details(self, page) -> dict:
        title = page.locator("h1").first.inner_text().strip() if page.locator("h1").count() else "Software Engineer"
        desc = page.locator("main").first.inner_text().strip() if page.locator("main").count() else ""
        return {"title": title, "location": "Remote", "description": desc[:15000], "job_url": page.url, "ats_provider": "Ashby"}

    def inspect_application_form(self, page) -> list:
        fields = []
        inputs = page.locator("form input, form select, form textarea")
        for idx in range(min(inputs.count(), 60)):
            el = inputs.nth(idx)
            t = (el.get_attribute("type") or "text").lower()
            if t in ("hidden", "submit", "button"):
                continue
            name = el.get_attribute("name") or el.get_attribute("id") or f"ashby_field_{idx}"
            label = el.get_attribute("aria-label") or el.get_attribute("placeholder") or name
            fields.append({"name": name, "label": label, "type": t, "required": el.get_attribute("required") is not None})
        return fields
