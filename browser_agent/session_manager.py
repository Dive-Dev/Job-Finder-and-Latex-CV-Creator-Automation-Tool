import re


CHALLENGE_PATTERNS = [
    re.compile(r"captcha|recaptcha|hcaptcha|turnstile|verify you are human", re.I),
    re.compile(r"two-factor|2fa|verification code|one-time password|mfa", re.I),
    re.compile(r"cloudflare|attention required|checking your browser", re.I),
]

AUTH_WALL_PATTERNS = [
    re.compile(r"sign in|log in|authwall|join linkedin|session expired", re.I),
]


def inspect_page_gate(url="", page_text="", title=""):
    """
    Detects CAPTCHA, MFA, anti-bot challenges, or login walls.
    Never attempts to bypass any gate; returns human-handoff status.
    """
    combined = f"{url} {title} {page_text[:4000]}"
    for pat in CHALLENGE_PATTERNS:
        if pat.search(combined):
            return {
                "blocked": True,
                "gate_type": "challenge_or_captcha",
                "action_required": "Human assistance required: solve CAPTCHA / MFA / verification in the visible browser window, then click Resume.",
            }

    url_low = (url or "").lower()
    if any(k in url_low for k in ("/login", "/signin", "/authwall", "/checkpoint", "login.ibm.com", "/oidc/", "/oauth2/", "/sso/", "authorize?")):
        return {
            "blocked": True,
            "gate_type": "login_required",
            "action_required": "Session not authenticated. Please log in manually in the visible Chrome window; auto-fill will resume automatically once signed in.",
        }

    title_low = (title or "").lower()
    if any(k in title_low for k in ("login.", "ibmid", "sign in", "log in", "authenticate")):
        return {
            "blocked": True,
            "gate_type": "login_required",
            "action_required": "Login required on this platform. Please sign in manually in the visible Chrome window; auto-fill will resume automatically.",
        }

    for pat in AUTH_WALL_PATTERNS:
        if pat.search(title or ""):
            return {
                "blocked": True,
                "gate_type": "login_required",
                "action_required": "Login required on this platform. Please sign in manually in the visible browser, then click Resume.",
            }

    return {"blocked": False, "gate_type": None, "action_required": ""}
