import os
import threading
import time
from browser_agent.session_manager import inspect_page_gate


class BrowserController:
    """
    Provides bounded retries, timeouts, pause/resume/stop controls,
    and screenshot capture for Playwright pages.
    """

    def __init__(self, screenshot_dir=None):
        self.screenshot_dir = screenshot_dir or os.path.join(
            os.path.dirname(os.path.dirname(__file__)), "output", "browser_screenshots"
        )
        self.lock = threading.Lock()
        self.paused = False
        self.stop_requested = False
        self.status = {
            "connected": False,
            "platform": "",
            "query": "",
            "activity": "Idle",
            "action_log": [],
            "batch_progress": None,
            "jobs_discovered": 0,
            "jobs_analyzed": 0,
            "jobs_shortlisted": 0,
            "resumes_generated": 0,
            "awaiting_approval": 0,
            "completed_verified": 0,
            "errors": [],
        }

    def pause(self):
        with self.lock:
            self.paused = True
            self.status["activity"] = "Paused by user"

    def resume(self):
        with self.lock:
            self.paused = False
            self.status["activity"] = "Resumed"

    def stop(self):
        with self.lock:
            self.stop_requested = True
            self.paused = False
            self.status["activity"] = "Stopping..."

    def wait_if_paused(self):
        while True:
            with self.lock:
                if self.stop_requested:
                    raise InterruptedError("Browser agent stopped by user.")
                if not self.paused:
                    return
            time.sleep(0.25)

    def navigate_with_retry(self, page, url, timeout_ms=20000, max_retries=2):
        last_err = None
        for attempt in range(max_retries + 1):
            self.wait_if_paused()
            try:
                page.goto(url, wait_until="domcontentloaded", timeout=timeout_ms)
                title = page.title() or ""
                text = page.inner_text("body")[:4000] if page.locator("body").count() else ""
                gate = inspect_page_gate(url=page.url, page_text=text, title=title)
                if gate["blocked"]:
                    self.pause()
                    with self.lock:
                        self.status["activity"] = gate["action_required"]
                    return {"ok": False, "gate": gate}
                return {"ok": True, "gate": None}
            except Exception as exc:
                last_err = exc
                if attempt < max_retries:
                    time.sleep(min(8.0, 1.5 * (2 ** attempt)))
        with self.lock:
            self.status["errors"].append(f"Navigation failed for {url}: {last_err}")
        return {"ok": False, "error": str(last_err)}

    def capture_screenshot(self, page, name="debug"):
        os.makedirs(self.screenshot_dir, exist_ok=True)
        safe = "".join(c for c in name if c.isalnum() or c in ("_", "-")) or "debug"
        path = os.path.join(self.screenshot_dir, f"{safe}_{int(time.time())}.png")
        page.screenshot(path=path, full_page=False)
        return path
