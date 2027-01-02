import os
import json
import time
import shutil
import subprocess
import requests
from dotenv import load_dotenv

_last_ollama_start_attempt = 0.0

load_dotenv()

CONFIG_FILE = os.path.join(os.path.dirname(__file__), 'local_llm_config.json')

DEFAULT_CONFIG = {
    "provider": "ollama",          # "ollama", "local_openai", "gemini"
    "ollama_url": "http://localhost:11434",
    "openai_url": "http://localhost:1234/v1",
    "model": "qwen2.5:0.5b",
    "temperature": 0.2,
    "timeout": 45
}

def get_llm_config():
    merged = dict(DEFAULT_CONFIG)
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
                cfg = json.load(f)
                merged.update(cfg)
        except Exception:
            pass
    prov = merged.get("provider", "ollama")
    merged["base_url"] = merged.get("ollama_url") if prov == "ollama" else merged.get("openai_url")
    merged["model_name"] = merged.get("model", "qwen2.5:0.5b")
    return merged

def save_llm_config(cfg_updates):
    current = get_llm_config()
    prov = cfg_updates.get("provider", current.get("provider", "ollama"))
    if "base_url" in cfg_updates:
        if prov == "ollama":
            current["ollama_url"] = cfg_updates["base_url"]
        else:
            current["openai_url"] = cfg_updates["base_url"]
    if "model_name" in cfg_updates:
        current["model"] = cfg_updates["model_name"]
    current.update(cfg_updates)
    current["base_url"] = current.get("ollama_url") if prov == "ollama" else current.get("openai_url")
    current["model_name"] = current.get("model", "llama3.2")
    try:
        with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
            json.dump(current, f, indent=2)
    except Exception as e:
        print(f"Error saving local LLM config: {e}")
    return current

def ensure_ollama_running(wait_seconds=6):
    """
    Ensures the local Ollama API server is running on localhost:11434.
    If not reachable, launches `ollama serve` in the background and waits briefly for it to come up.
    """
    global _last_ollama_start_attempt
    config = get_llm_config()
    ollama_base = config.get("ollama_url", "http://localhost:11434").rstrip('/')
    try:
        r = requests.get(f"{ollama_base}/api/tags", timeout=1.0)
        if r.status_code == 200:
            return True
    except Exception:
        pass

    now = time.time()
    if now - _last_ollama_start_attempt < 15:
        return False
    _last_ollama_start_attempt = now

    ollama_bin = shutil.which("ollama")
    if not ollama_bin and os.name == "nt":
        candidates = [
            os.path.expandvars(r"%LOCALAPPDATA%\Programs\Ollama\ollama.exe"),
            os.path.expandvars(r"%ProgramFiles%\Ollama\ollama.exe"),
        ]
        for c in candidates:
            if c and os.path.exists(c):
                ollama_bin = c
                break

    if not ollama_bin:
        return False

    try:
        popen_kwargs = {
            "stdout": subprocess.DEVNULL,
            "stderr": subprocess.DEVNULL,
            "stdin": subprocess.DEVNULL,
        }
        if os.name == "nt":
            popen_kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)
            si = subprocess.STARTUPINFO()
            si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
            si.wShowWindow = 0
            popen_kwargs["startupinfo"] = si
        else:
            popen_kwargs["start_new_session"] = True
        subprocess.Popen([ollama_bin, "serve"], **popen_kwargs)
    except Exception as e:
        print(f"[Ollama] Auto-start notice: {e}")
        return False

    deadline = time.time() + max(1, wait_seconds)
    while time.time() < deadline:
        try:
            r = requests.get(f"{ollama_base}/api/tags", timeout=0.8)
            if r.status_code == 200:
                return True
        except Exception:
            pass
        time.sleep(0.4)
    return False


def detect_local_models():
    """
    Auto-detects running local model instances (Ollama, LM Studio / LocalAI / vLLM)
    and queries available models.
    """
    config = get_llm_config()
    results = {
        "ollama": {"connected": False, "models": [], "url": config.get("ollama_url", "http://localhost:11434")},
        "local_openai": {"connected": False, "models": [], "url": config.get("openai_url", "http://localhost:1234/v1")},
        "gemini": {"connected": bool(os.getenv("GEMINI_API_KEY", "").strip())},
        "active_provider": config.get("provider", "ollama"),
        "active_model": config.get("model", "llama3.2")
    }

    # 1. Check Ollama (normalize localhost -> 127.0.0.1 to avoid Windows IPv6 ::1 2s stall)
    try:
        ollama_base = config.get("ollama_url", "http://127.0.0.1:11434").replace("://localhost:", "://127.0.0.1:").rstrip('/')
        r = requests.get(f"{ollama_base}/api/tags", timeout=1.2)
        if r.status_code == 200:
            data = r.json()
            models = [m.get("name") for m in data.get("models", []) if m.get("name")]
            results["ollama"]["connected"] = True
            results["ollama"]["models"] = models
    except Exception:
        pass

    # 2. Check OpenAI Compatible (only if configured/active, with short 0.3s timeout)
    if config.get("provider") == "local_openai":
        try:
            openai_base = config.get("openai_url", "http://127.0.0.1:1234/v1").replace("://localhost:", "://127.0.0.1:").rstrip('/')
            r = requests.get(f"{openai_base}/models", timeout=0.3)
            if r.status_code == 200:
                data = r.json()
                models = [m.get("id") for m in data.get("data", []) if m.get("id")]
                results["local_openai"]["connected"] = True
                results["local_openai"]["models"] = models
        except Exception:
            pass

    return results

def query_ollama(prompt, system_prompt=None, model=None, json_mode=False, timeout=None):
    config = get_llm_config()
    base_url = config.get("ollama_url", "http://localhost:11434").rstrip('/')
    target_model = model or config.get("model", "qwen2.5:0.5b")
    timeout = timeout or config.get("timeout", 45)

    payload = {
        "model": target_model,
        "prompt": prompt,
        "stream": False,
        "options": {
            "temperature": config.get("temperature", 0.2)
        }
    }
    if system_prompt:
        payload["system"] = system_prompt
    if json_mode:
        payload["format"] = "json"

    t0 = time.time()
    resp = requests.post(f"{base_url}/api/generate", json=payload, timeout=timeout)

    # If requested model not found (404), check installed models on Ollama and fallback
    if resp.status_code == 404:
        try:
            tags_resp = requests.get(f"{base_url}/api/tags", timeout=3)
            if tags_resp.status_code == 200:
                avail = [m.get("name") for m in tags_resp.json().get("models", []) if m.get("name")]
                if avail and avail[0] != target_model:
                    fallback_model = avail[0]
                    payload["model"] = fallback_model
                    resp = requests.post(f"{base_url}/api/generate", json=payload, timeout=timeout)
                    target_model = fallback_model
        except Exception:
            pass

    elapsed_ms = int((time.time() - t0) * 1000)

    if resp.status_code == 200:
        data = resp.json()
        return {
            "success": True,
            "text": data.get("response", "").strip(),
            "model": target_model,
            "provider": "ollama",
            "latency_ms": elapsed_ms
        }
    else:
        raise Exception(f"Ollama error {resp.status_code}: {resp.text}")

def query_local_openai(prompt, system_prompt=None, model=None, json_mode=False, timeout=None):
    config = get_llm_config()
    base_url = config.get("openai_url", "http://localhost:1234/v1").rstrip('/')
    target_model = model or config.get("model", "local-model")
    timeout = timeout or config.get("timeout", 45)

    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    payload = {
        "model": target_model,
        "messages": messages,
        "temperature": config.get("temperature", 0.2)
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    t0 = time.time()
    resp = requests.post(f"{base_url}/chat/completions", json=payload, timeout=timeout)
    elapsed_ms = int((time.time() - t0) * 1000)

    if resp.status_code == 200:
        data = resp.json()
        content = data["choices"][0]["message"]["content"]
        return {
            "success": True,
            "text": content.strip(),
            "model": target_model,
            "provider": "local_openai",
            "latency_ms": elapsed_ms
        }
    else:
        raise Exception(f"Local OpenAI endpoint error {resp.status_code}: {resp.text}")

def query_gemini(prompt, system_prompt=None):
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise Exception("GEMINI_API_KEY not set")
    import google.generativeai as genai
    genai.configure(api_key=api_key)
    try:
        model = genai.GenerativeModel("gemini-1.5-flash")
    except Exception:
        model = genai.GenerativeModel("gemini-pro")

    full_prompt = f"{system_prompt}\n\n{prompt}" if system_prompt else prompt
    t0 = time.time()
    response = model.generate_content(full_prompt)
    elapsed_ms = int((time.time() - t0) * 1000)
    return {
        "success": True,
        "text": response.text.strip(),
        "model": "gemini",
        "provider": "gemini",
        "latency_ms": elapsed_ms
    }

def query_llm(prompt, system_prompt=None, json_mode=False, timeout=None):
    """
    Main entrypoint: executes the prompt against the user's selected Local Model
    (Ollama, LM Studio / Local OpenAI, or Gemini), with automatic fallback.
    """
    config = get_llm_config()
    provider = config.get("provider", "ollama")

    errors = []

    # Try configured provider first
    if provider == "ollama":
        try:
            return query_ollama(prompt, system_prompt=system_prompt, json_mode=json_mode, timeout=timeout)
        except Exception as e:
            errors.append(f"Ollama: {e}")
    elif provider == "local_openai":
        try:
            return query_local_openai(prompt, system_prompt=system_prompt, json_mode=json_mode, timeout=timeout)
        except Exception as e:
            errors.append(f"Local OpenAI: {e}")
    elif provider == "gemini":
        try:
            return query_gemini(prompt, system_prompt=system_prompt)
        except Exception as e:
            errors.append(f"Gemini: {e}")

    # Fallback attempt 1: if Ollama failed or not set, try Local OpenAI (LM Studio)
    if provider != "local_openai":
        try:
            return query_local_openai(prompt, system_prompt=system_prompt, json_mode=json_mode, timeout=6)
        except Exception as e:
            errors.append(f"Local OpenAI fallback: {e}")

    # Fallback attempt 2: only allow cloud Gemini fallback if explicitly opted in via ALLOW_CLOUD_FALLBACK=true
    allow_cloud = os.getenv("ALLOW_CLOUD_FALLBACK", "false").lower() == "true"
    if provider != "gemini" and allow_cloud and os.getenv("GEMINI_API_KEY", "").strip():
        try:
            return query_gemini(prompt, system_prompt=system_prompt)
        except Exception as e:
            errors.append(f"Gemini fallback: {e}")

    # If all LLM calls failed, return clean error payload so heuristics take over
    return {
        "success": False,
        "text": "",
        "error": " | ".join(errors) or "Local LLM unreachable. Please launch Ollama or LM Studio.",
        "provider": "none"
    }
