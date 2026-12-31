from browser_agent.platform_adapters.base import BasePlatformAdapter


class WorkdayAdapter(BasePlatformAdapter):
    platform_name = "workday"

    def can_handle(self, url: str) -> bool:
        return "myworkdayjobs.com" in (url or "").lower()

    def extract_job_details(self, page) -> dict:
        title = page.locator("h2[data-automation-id='jobPostingHeader'], h1").first.inner_text().strip() if page.locator("h1, h2").count() else "Software Engineer"
        desc = page.locator("[data-automation-id='jobPostingDescription'], main").first.inner_text().strip() if page.locator("main, [data-automation-id='jobPostingDescription']").count() else ""
        return {"title": title, "location": "See Posting", "description": desc[:15000], "job_url": page.url, "ats_provider": "Workday"}

    def inspect_application_form(self, page) -> list:
        fields = []
        inputs = page.locator("input, select, textarea")
        for idx in range(min(inputs.count(), 60)):
            el = inputs.nth(idx)
            t = (el.get_attribute("type") or "text").lower()
            if t in ("hidden", "submit", "button"):
                continue
            name = el.get_attribute("data-automation-id") or el.get_attribute("name") or f"workday_field_{idx}"
            label = el.get_attribute("aria-label") or el.get_attribute("placeholder") or name
            fields.append({"name": name, "label": label, "type": t, "required": el.get_attribute("aria-required") == "true"})
        return fields
