import os
import shutil
import subprocess
import time
import urllib.request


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
        self._browser = None
        self._context = None
        self._proc = None
        self._cdp_port = int(os.getenv("BROWSER_CDP_PORT", 9222))

    def _find_system_browser(self):
        candidates = [
            shutil.which("chrome"),
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
            shutil.which("msedge"),
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        ]
        for c in candidates:
            if c and os.path.exists(c):
                return c
        return None

    def _cdp_ready(self):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{self._cdp_port}/json/version", timeout=0.8) as r:
                return r.status == 200
        except Exception:
            return False

    def _start_native_cdp(self):
        browser_exe = self._find_system_browser()
        if not browser_exe:
            return None
        os.makedirs(self.profile_dir, exist_ok=True)
        if not self._cdp_ready():
            port = os.getenv("PORT", "5000")
            ext_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "chrome_extension"))
            cmd = [
                browser_exe,
                f"--remote-debugging-port={self._cdp_port}",
                f"--user-data-dir={self.profile_dir}",
                "--no-first-run",
                "--no-default-browser-check",
                "--start-maximized",
            ]
            if os.path.isdir(ext_dir):
                cmd.append("--disable-features=DisableLoadExtensionCommandLineSwitch")
                cmd.append(f"--load-extension={ext_dir}")
            cmd.append(f"http://127.0.0.1:{port}/#/browser")
            popen_kwargs = {"stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL}
            if os.name == "nt":
                popen_kwargs["creationflags"] = getattr(subprocess, "DETACHED_PROCESS", 0x00000008)
            self._proc = subprocess.Popen(cmd, **popen_kwargs)
            deadline = time.time() + 10.0
            while time.time() < deadline:
                if self._cdp_ready():
                    break
                time.sleep(0.25)
        if not self._cdp_ready():
            return None
        self._browser = self._playwright.chromium.connect_over_cdp(f"http://127.0.0.1:{self._cdp_port}")
        if self._browser.contexts:
            self._context = self._browser.contexts[0]
        else:
            self._context = self._browser.new_context(no_viewport=True)
        return self._context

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

        # In visible interactive mode, prefer native Chrome/Edge + CDP so the user gets
        # a 100% normal, hardware-accelerated, secure browser with zero Playwright test flags.
        if not self.headless and not self.record_video:
            try:
                native_ctx = self._start_native_cdp()
                if native_ctx is not None:
                    return native_ctx
            except Exception as cdp_exc:
                print(f"[BrowserManager] Native CDP fallback notice: {cdp_exc}")
        fast_args = [
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-component-update",
            "--disable-default-apps",
        ]
        launch_kwargs = {
            "user_data_dir": self.profile_dir,
            "headless": self.headless,
            "ignore_https_errors": False,
            "args": fast_args,
        }
        if self.headless or self.record_video:
            launch_kwargs["viewport"] = {"width": 1280, "height": 840}
        else:
            launch_kwargs["no_viewport"] = True
            launch_kwargs["args"] = fast_args + ["--start-maximized"]
            launch_kwargs["ignore_default_args"] = ["--enable-automation"]
        if self.record_video:
            os.makedirs(self.video_dir, exist_ok=True)
            launch_kwargs["record_video_dir"] = self.video_dir
            launch_kwargs["record_video_size"] = {"width": 1280, "height": 840}

        preferred_channel = os.getenv("BROWSER_CHANNEL", "").strip()
        channels_to_try = [preferred_channel] if preferred_channel else ["chrome", "msedge", None]
        last_err = None
        for ch in channels_to_try:
            try:
                kw = dict(launch_kwargs)
                if ch:
                    kw["channel"] = ch
                self._context = self._playwright.chromium.launch_persistent_context(**kw)
                last_err = None
                break
            except Exception as exc:
                last_err = exc
                continue
        if last_err is not None and self._context is None:
            raise last_err
        if not self.headless:
            try:
                has_jobpulse = any(
                    "127.0.0.1:5000" in (p.url or "") or "localhost:5000" in (p.url or "")
                    for p in self._context.pages
                )
                if not has_jobpulse:
                    first_page = self._context.pages[0] if self._context.pages else self._context.new_page()
                    first_page.goto("http://127.0.0.1:5000/#/browser", wait_until="domcontentloaded", timeout=5000)
            except Exception:
                pass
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
            if self._browser is not None:
                try:
                    self._browser.close()
                except Exception:
                    pass
            elif self._context is not None:
                try:
                    self._context.close()
                except Exception:
                    pass
            if self._proc is not None and self._proc.poll() is None:
                try:
                    self._proc.terminate()
                except Exception:
                    pass
        finally:
            self._browser = None
            self._context = None
            self._proc = None
            if self._playwright is not None:
                try:
                    self._playwright.stop()
                except Exception:
                    pass
                self._playwright = None
