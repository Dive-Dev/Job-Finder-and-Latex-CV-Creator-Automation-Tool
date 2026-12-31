from browser_agent.platform_adapters.base import BasePlatformAdapter


class GreenhouseAdapter(BasePlatformAdapter):
    """
    Milestone 1 adapter for Greenhouse-hosted career portals (boards.greenhouse.io / job-boards.greenhouse.io).
    Extracts visible JD & inspects application form fields without auto-submitting.
    """

    platform_name = "greenhouse"

    def can_handle(self, url: str) -> bool:
        u = (url or "").lower()
        return "greenhouse.io" in u

    def extract_job_details(self, page) -> dict:
        title = ""
        for sel in ("h1.app-title", "h1", ".job-title"):
            loc = page.locator(sel)
            if loc.count() > 0:
                title = (loc.first.inner_text() or "").strip()
                if title:
                    break

        location = ""
        for sel in (".location", "[class*='location']"):
            loc = page.locator(sel)
            if loc.count() > 0:
                location = (loc.first.inner_text() or "").strip()
                if location:
                    break

        desc = ""
        for sel in ("#content", ".content", "main", "body"):
            loc = page.locator(sel)
            if loc.count() > 0:
                desc = (loc.first.inner_text() or "").strip()
                if len(desc) > 100:
                    break

        return {
            "title": title or "Software Engineer",
            "location": location or "Remote",
            "description": desc[:15000],
            "job_url": page.url,
            "ats_provider": "Greenhouse",
        }

    def inspect_application_form(self, page) -> list:
        fields = []
        inputs = page.locator("form input, form select, form textarea")
        count = min(inputs.count(), 60)
        for idx in range(count):
            el = inputs.nth(idx)
            input_type = (el.get_attribute("type") or "text").lower()
            if input_type in ("hidden", "submit", "button"):
                continue
            name = el.get_attribute("name") or el.get_attribute("id") or f"field_{idx}"
            label = el.get_attribute("aria-label") or el.get_attribute("placeholder") or name
            required = el.get_attribute("required") is not None or el.get_attribute("aria-required") == "true"
            fields.append({
                "name": name,
                "label": label,
                "type": input_type,
                "required": required,
            })
        return fields
