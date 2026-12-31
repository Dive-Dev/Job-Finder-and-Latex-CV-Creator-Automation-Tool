import os


DEFAULT_PROFILE_DIR = os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "output", "browser_profile"
)


class BrowserManager:
    """
    Manages a user-controlled, visible Playwright persistent Chromium context.
    Never extracts, reads, logs, or stores passwords, cookies, or session tokens.
    """

    def __init__(self, profile_dir=None, headless=False):
        self.profile_dir = profile_dir or DEFAULT_PROFILE_DIR
        self.headless = headless
        self._playwright = None
        self._context = None

    def is_playwright_available(self):
        try:
            import playwright.sync_api  # noqa: F401
            return True
        except ImportError:
            return False

    def start(self):
        if self._context is not None:
            return self._context
        try:
            from playwright.sync_api import sync_playwright
        except ImportError as exc:
            raise RuntimeError(
                "Playwright is not installed. Run `pip install playwright && playwright install chromium`."
            ) from exc

        os.makedirs(self.profile_dir, exist_ok=True)
        self._playwright = sync_playwright().start()
        self._context = self._playwright.chromium.launch_persistent_context(
            user_data_dir=self.profile_dir,
            headless=self.headless,
            viewport={"width": 1280, "height": 840},
        )
        return self._context

    def new_page(self):
        ctx = self.start()
        return ctx.new_page()

    def stop(self):
        try:
            if self._context is not None:
                self._context.close()
        finally:
            self._context = None
            if self._playwright is not None:
                self._playwright.stop()
                self._playwright = None
