from browser_agent.platform_adapters.base import BasePlatformAdapter


class WellfoundAdapter(BasePlatformAdapter):
    platform_name = "wellfound"

    def can_handle(self, url: str) -> bool:
        u = (url or "").lower()
        return "wellfound.com" in u or "angel.co" in u

    def extract_job_details(self, page) -> dict:
        title = page.locator("h1").first.inner_text().strip() if page.locator("h1").count() else "Software Engineer"
        desc = page.locator("main").first.inner_text().strip() if page.locator("main").count() else ""
        return {"title": title, "location": "See Posting", "description": desc[:15000], "job_url": page.url, "ats_provider": "Wellfound"}

    def inspect_application_form(self, page) -> list:
        return []
