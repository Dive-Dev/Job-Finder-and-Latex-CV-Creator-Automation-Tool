import os


DEFAULT_PROFILE_DIR = os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "output", "browser_profile"
)
DEFAULT_VIDEO_DIR = os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "output", "browser_videos"
)


class BrowserManager:
    """
    Manages a user-controlled, visible Playwright persistent Chromium context.
    Never extracts, reads, logs, or stores passwords, cookies, or session tokens.
    """

    def __init__(self, profile_dir=None, headless=False, record_video=False, video_dir=None):
        self.profile_dir = profile_dir or DEFAULT_PROFILE_DIR
        self.headless = headless
        self.record_video = record_video
        self.video_dir = video_dir or DEFAULT_VIDEO_DIR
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
            try:
                _ = self._context.pages
                # Probe context liveness so closed windows auto-recover
                if self._context.browser is None or self._context.browser.is_connected():
                    return self._context
            except Exception:
                pass
            self.stop()
        try:
            from playwright.sync_api import sync_playwright
        except ImportError as exc:
            raise RuntimeError(
                "Playwright is not installed. Run `pip install playwright && playwright install chromium`."
            ) from exc

        os.makedirs(self.profile_dir, exist_ok=True)
        self._playwright = sync_playwright().start()
        launch_kwargs = {
            "user_data_dir": self.profile_dir,
            "headless": self.headless,
            "viewport": {"width": 1280, "height": 840},
        }
        if self.record_video:
            os.makedirs(self.video_dir, exist_ok=True)
            launch_kwargs["record_video_dir"] = self.video_dir
            launch_kwargs["record_video_size"] = {"width": 1280, "height": 840}
        self._context = self._playwright.chromium.launch_persistent_context(**launch_kwargs)
        return self._context

    def new_page(self):
        ctx = self.start()
        try:
            return ctx.new_page()
        except Exception:
            self.stop()
            ctx = self.start()
            return ctx.new_page()

    def stop(self):
        try:
            if self._context is not None:
                try:
                    self._context.close()
                except Exception:
                    pass
        finally:
            self._context = None
            if self._playwright is not None:
                try:
                    self._playwright.stop()
                except Exception:
                    pass
                self._playwright = None
