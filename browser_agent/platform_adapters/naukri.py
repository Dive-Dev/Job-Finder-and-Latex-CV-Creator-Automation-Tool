from browser_agent.platform_adapters.base import BasePlatformAdapter


class NaukriAdapter(BasePlatformAdapter):
    platform_name = "naukri"

    def can_handle(self, url: str) -> bool:
        return "naukri.com" in (url or "").lower()

    def extract_job_details(self, page) -> dict:
        title = page.locator("h1").first.inner_text().strip() if page.locator("h1").count() else "Software Engineer"
        desc = page.locator("section.job-desc, main").first.inner_text().strip() if page.locator("section.job-desc, main").count() else ""
        return {"title": title, "location": "India", "description": desc[:15000], "job_url": page.url, "ats_provider": "Naukri"}

    def inspect_application_form(self, page) -> list:
        return []
