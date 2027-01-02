import os
import io
import shutil
import tarfile
import logging
import subprocess
import requests

logger = logging.getLogger(__name__)

LATEX_DIR = os.path.dirname(__file__)
OUTPUT_DIR = os.path.join(os.path.dirname(LATEX_DIR), 'output')
os.makedirs(OUTPUT_DIR, exist_ok=True)

def compile_latex_to_pdf(tex_code: str, output_pdf_filename: str) -> dict:
    """
    Compiles LaTeX source code into a valid PDF file.
    Tries:
      1. Local TeX compiler (pdflatex, tectonic, xelatex) if available in system PATH.
      2. Cloud LaTeX compiler (latexonline.cc via multipart gzip tarball) with 30s timeout.
    Returns:
      {
        "pdf_compiled": bool,
        "pdf_path": str or None,
        "pdf_filename": str or None,
        "compiler_source": "local" | "cloud" | None,
        "error": str or None
      }
    """
    if not output_pdf_filename.endswith('.pdf'):
        output_pdf_filename += '.pdf'

    target_pdf_path = os.path.join(OUTPUT_DIR, output_pdf_filename)
    base_tex_filename = output_pdf_filename.replace('.pdf', '.tex')
    target_tex_path = os.path.join(OUTPUT_DIR, base_tex_filename)

    # Ensure tex file is written
    try:
        with open(target_tex_path, 'w', encoding='utf-8') as f:
            f.write(tex_code)
    except Exception as e:
        logger.warning(f"Could not write target tex file: {e}")

    # 1. Try local compiler first
    local_compiler = shutil.which("pdflatex") or shutil.which("tectonic") or shutil.which("xelatex")
    if local_compiler:
        try:
            if "tectonic" in local_compiler:
                cmd = [local_compiler, target_tex_path, "--outdir", OUTPUT_DIR]
            else:
                cmd = [local_compiler, "-interaction=nonstopmode", f"-output-directory={OUTPUT_DIR}", target_tex_path]
            
            res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=25)
            if os.path.exists(target_pdf_path) and os.path.getsize(target_pdf_path) > 1000:
                logger.info(f"Local compilation succeeded: {target_pdf_path}")
                return {
                    "pdf_compiled": True,
                    "pdf_path": target_pdf_path,
                    "pdf_filename": output_pdf_filename,
                    "compiler_source": "local",
                    "error": None
                }
        except Exception as e:
            logger.warning(f"Local LaTeX compilation failed: {e}")

    # 2. Cloud compilation via latexonline.cc ONLY if explicitly opted in (privacy-first)
    if os.getenv("ALLOW_REMOTE_LATEX", "false").lower() == "true":
        cloud_endpoints = [
            "https://latexonline.cc/data?target=main.tex",
        ]

        for endpoint in cloud_endpoints:
            try:
                tar_buf = io.BytesIO()
                with tarfile.open(fileobj=tar_buf, mode="w:gz") as tar:
                    tex_bytes = tex_code.encode("utf-8")
                    tar_info = tarfile.TarInfo(name="main.tex")
                    tar_info.size = len(tex_bytes)
                    tar.addfile(tar_info, io.BytesIO(tex_bytes))

                tar_buf.seek(0)
                files = {
                    "file": ("archive.tar.gz", tar_buf.getvalue(), "application/gzip")
                }

                resp = requests.post(endpoint, files=files, timeout=35)
                if resp.status_code == 200 and resp.content.startswith(b"%PDF"):
                    with open(target_pdf_path, "wb") as pf:
                        pf.write(resp.content)
                    logger.info(f"Cloud LaTeX compilation succeeded: {target_pdf_path} ({len(resp.content)} bytes)")
                    return {
                        "pdf_compiled": True,
                        "pdf_path": target_pdf_path,
                        "pdf_filename": output_pdf_filename,
                        "compiler_source": "cloud",
                        "error": None
                    }
                else:
                    err_snippet = resp.text[:400] if resp.text else f"Status {resp.status_code}"
                    logger.warning(f"Cloud compile endpoint {endpoint} returned status {resp.status_code}: {err_snippet}")
            except Exception as e:
                logger.warning(f"Cloud compilation error on {endpoint}: {e}")

    # Never serve a stale cached PDF when the current compilation failed
    return {
        "pdf_compiled": False,
        "pdf_path": None,
        "pdf_filename": None,
        "compiler_source": None,
        "error": "Local LaTeX compiler not found or compilation failed (remote compilation disabled by default)."
    }


def render_profile_to_pdf(profile: dict, output_pdf_filename: str = "Divesh_S_Resume.pdf", job_data: dict = None) -> dict:
    """
    Renders a clean, single-page ATS-friendly PDF from the verified candidate profile
    (tailored to job_data's retrieved JD when provided) using headless Chromium (Playwright)
    in an isolated subprocess so it works locally even when pdflatex/tectonic is not installed.
    """
    import html as _html
    import json
    import sys

    if not output_pdf_filename.endswith(".pdf"):
        output_pdf_filename += ".pdf"
    target_pdf_path = os.path.join(OUTPUT_DIR, os.path.basename(output_pdf_filename))

    p = profile or {}
    if job_data:
        try:
            from ai.cv_tailor import tailor_profile_for_job_pdf
            p = tailor_profile_for_job_pdf(p, job_data)
        except Exception:
            pass
    esc = lambda s: _html.escape(str(s or ""))
    contact_parts = [p.get("location"), p.get("phone"), p.get("email"), p.get("linkedin"), p.get("github")]
    contact_line = " | ".join(esc(x) for x in contact_parts if x)

    skills_html = ""
    raw_skills = p.get("skills") or {}
    if isinstance(raw_skills, dict):
        for cat, items in raw_skills.items():
            if items:
                vals = ", ".join(esc(i) for i in items) if isinstance(items, list) else esc(items)
                skills_html += f"<div class='row'><b>{esc(cat)}:</b> {vals}</div>"

    exp_html = ""
    for e in (p.get("experience") or [])[:6]:
        bullets = "".join(f"<li>{esc(b)}</li>" for b in (e.get("bullets") or [])[:3])
        exp_html += (
            f"<div class='item'><div class='item-head'><b>{esc(e.get('company'))} &mdash; {esc(e.get('role'))}</b>"
            f"<span>{esc(e.get('dates'))}</span></div><ul>{bullets}</ul></div>"
        )

    proj_html = ""
    for pr in (p.get("projects") or [])[:4]:
        bullets = "".join(f"<li>{esc(b)}</li>" for b in (pr.get("bullets") or [])[:2])
        proj_html += (
            f"<div class='item'><div class='item-head'><b>{esc(pr.get('name'))}</b>"
            f"<span>{esc(pr.get('tech'))}</span></div><ul>{bullets}</ul></div>"
        )

    edu_html = ""
    for ed in (p.get("education") or []):
        edu_html += f"<div class='item-head'><b>{esc(ed.get('degree'))}</b>, {esc(ed.get('institution'))}<span>{esc(ed.get('dates'))}</span></div>"

    certs = ", ".join(esc(c) for c in (p.get("certifications") or []))
    langs = ", ".join(esc(l) for l in (p.get("languages") or []))

    doc_html = f"""<!doctype html><html><head><meta charset='utf-8'><style>
    @page {{ size: A4; margin: 0.42in; }}
    body {{ font-family: Arial, Helvetica, sans-serif; font-size: 9.2pt; line-height: 1.32; color: #111; margin: 0; }}
    .hdr {{ text-align: center; margin-bottom: 6px; }}
    .hdr h1 {{ font-size: 16pt; margin: 0 0 2px 0; }}
    .hdr .sub {{ font-size: 8.5pt; color: #333; }}
    h2 {{ font-size: 10pt; text-transform: uppercase; border-bottom: 1px solid #222; margin: 7px 0 3px 0; padding-bottom: 1px; }}
    .row {{ margin-bottom: 2px; }}
    .item {{ margin-bottom: 4px; }}
    .item-head {{ display: flex; justify-content: space-between; font-size: 9.2pt; }}
    ul {{ margin: 1px 0 2px 16px; padding: 0; }}
    li {{ margin: 0; }}
    </style></head><body>
    <div class='hdr'><h1>{esc(p.get('name') or 'Candidate Resume')}</h1><div class='sub'>{contact_line}</div></div>
    <h2>Professional Summary</h2><div>{esc(p.get('summary'))}</div>
    <h2>Technical Skills</h2>{skills_html}
    <h2>Experience</h2>{exp_html}
    <h2>Projects</h2>{proj_html}
    <h2>Education &amp; Certifications</h2>{edu_html}
    {f"<div class='row'><b>Certifications:</b> {certs}</div>" if certs else ""}
    {f"<div class='row'><b>Languages:</b> {langs}</div>" if langs else ""}
    </body></html>"""

    script = (
        "import sys\n"
        "from playwright.sync_api import sync_playwright\n"
        "html = sys.stdin.read()\n"
        "with sync_playwright() as pw:\n"
        "    b = pw.chromium.launch(headless=True)\n"
        "    pg = b.new_page()\n"
        "    pg.set_content(html, wait_until='load')\n"
        f"    pg.pdf(path={json.dumps(target_pdf_path)}, format='A4', print_background=True)\n"
        "    b.close()\n"
    )
    try:
        subprocess.run([sys.executable, "-c", script], input=doc_html, text=True, timeout=25, check=True)
        if os.path.exists(target_pdf_path) and os.path.getsize(target_pdf_path) > 1000:
            return {
                "pdf_compiled": True,
                "pdf_path": target_pdf_path,
                "pdf_filename": os.path.basename(target_pdf_path),
                "compiler_source": "playwright_ats",
                "error": None,
            }
    except Exception as exc:
        logger.warning(f"Playwright PDF fallback failed: {exc}")

    return {"pdf_compiled": False, "pdf_path": None, "pdf_filename": None, "compiler_source": None, "error": "PDF generation failed."}


def validate_pdf_ats(pdf_path):
    """
    Performs ATS quality checks on a compiled PDF:
    - Exists and non-empty (> 1 KB)
    - Valid %PDF header
    - Page count check (if pypdf or pdfinfo is available)
    """
    if not pdf_path or not os.path.exists(pdf_path):
        return {"valid": False, "errors": ["PDF file does not exist."], "page_count": 0}
    size = os.path.getsize(pdf_path)
    if size < 1000:
        return {"valid": False, "errors": [f"PDF too small ({size} bytes)."], "page_count": 0}
    with open(pdf_path, "rb") as f:
        header = f.read(5)
    if header != b"%PDF-":
        return {"valid": False, "errors": ["Invalid PDF header."], "page_count": 0}

    page_count = None
    try:
        import pypdf
        reader = pypdf.PdfReader(pdf_path)
        page_count = len(reader.pages)
        extracted_text = "\n".join(p.extract_text() or "" for p in reader.pages).strip()
        if len(extracted_text) < 100:
            return {"valid": False, "errors": ["PDF text extraction yielded < 100 chars (not ATS-readable)."], "page_count": page_count}
    except ImportError:
        pass
    except Exception as e:
        return {"valid": False, "errors": [f"PDF parse error: {e}"], "page_count": 0}

    warnings = []
    if page_count is not None and page_count > 2:
        warnings.append(f"Resume is {page_count} pages (recommended <= 2).")
    return {"valid": True, "errors": [], "warnings": warnings, "page_count": page_count, "size_bytes": size}
