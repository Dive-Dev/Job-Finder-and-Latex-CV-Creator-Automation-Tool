from sheets.local_db import save_agent_run_checkpoint, get_latest_agent_run


def save_browser_checkpoint(run_id, platform, query, processed_urls, status="running", error=""):
    save_agent_run_checkpoint(
        run_id=run_id,
        run_type="browser_agent",
        status=status,
        phase=f"browser:{platform}",
        progress=min(99, len(processed_urls)),
        config={"platform": platform, "query": query},
        checkpoint={"processed_urls": list(processed_urls)[-200:]},
        error=error,
    )


def get_recovery_instructions(gate_type, platform):
    if gate_type == "challenge_or_captcha":
        return f"Paused on {platform}: please solve the CAPTCHA/MFA challenge in the visible browser window, then click Resume."
    if gate_type == "login_required":
        return f"Paused on {platform}: please log in manually in the visible browser window, then click Resume."
    return f"Inspect the visible browser window for {platform} and click Resume once ready."


def load_last_browser_checkpoint():
    return get_latest_agent_run(run_type="browser_agent")
