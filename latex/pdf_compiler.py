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
