from browser_agent.platform_adapters.base import BasePlatformAdapter


class IndeedAdapter(BasePlatformAdapter):
    platform_name = "indeed"

    def can_handle(self, url: str) -> bool:
        return "indeed." in (url or "").lower()

    def extract_job_details(self, page) -> dict:
        title = page.locator("h1").first.inner_text().strip() if page.locator("h1").count() else "Software Engineer"
        desc = page.locator("#jobDescriptionText, main").first.inner_text().strip() if page.locator("#jobDescriptionText, main").count() else ""
        return {"title": title, "location": "See Posting", "description": desc[:15000], "job_url": page.url, "ats_provider": "Indeed"}

    def inspect_application_form(self, page) -> list:
        return []
