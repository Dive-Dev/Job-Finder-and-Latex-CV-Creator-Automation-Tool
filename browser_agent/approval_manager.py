import hashlib
import json
import os
import uuid
from sheets.local_db import get_connection

APPLICATION_STATES = [
    "JOB_DISCOVERED",
    "JD_ANALYZED",
    "JOB_QUALIFIED",
    "RESUME_GENERATED",
    "DOCUMENTS_VALIDATED",
    "FORM_PREPARED",
    "REVIEW_PENDING",
    "USER_APPROVED",
    "USER_SUBMITTED",
    "SUBMISSION_VERIFIED",
]


def _sha256_file(path):
    if not path or not os.path.exists(path):
        return ""
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            h.update(chunk)
    return h.hexdigest()


def compute_snapshot_hash(job_id, destination_url, resume_path="", cover_letter_path="", answers=None):
    """Computes an immutable SHA-256 digest of the job, destination, documents, and answers."""
    payload = {
        "job_id": str(job_id or ""),
        "destination_url": str(destination_url or "").strip(),
        "resume_sha256": _sha256_file(resume_path),
        "resume_path": str(resume_path or ""),
        "cover_letter_sha256": _sha256_file(cover_letter_path),
        "cover_letter_path": str(cover_letter_path or ""),
        "answers": answers or {},
    }
    encoded = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def prepare_review_snapshot(job_id, destination_url, resume_path="", cover_letter_path="", answers=None, missing_fields=None):
    """
    Creates or updates an application snapshot in REVIEW_PENDING.
    If an existing USER_APPROVED snapshot has a different hash, invalidates prior approval.
    """
    new_hash = compute_snapshot_hash(job_id, destination_url, resume_path, cover_letter_path, answers)
    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT * FROM application_snapshots WHERE job_id = ?", (job_id,)
        ).fetchone()
        invalidated_reason = ""
        if existing and existing["state"] == "USER_APPROVED" and existing["snapshot_hash"] != new_hash:
            invalidated_reason = "Material change detected in job, documents, or answers; prior approval invalidated."

        snap_id = existing["id"] if existing else str(uuid.uuid4())
        conn.execute(
            """
            INSERT INTO application_snapshots (
                id, job_id, state, snapshot_hash, destination_url, resume_path, cover_letter_path,
                answers_json, missing_fields_json, approved_at, invalidated_reason, updated_at
            )
            VALUES (?, ?, 'REVIEW_PENDING', ?, ?, ?, ?, ?, ?, NULL, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(job_id) DO UPDATE SET
                state = 'REVIEW_PENDING',
                snapshot_hash = excluded.snapshot_hash,
                destination_url = excluded.destination_url,
                resume_path = excluded.resume_path,
                cover_letter_path = excluded.cover_letter_path,
                answers_json = excluded.answers_json,
                missing_fields_json = excluded.missing_fields_json,
                approved_at = NULL,
                invalidated_reason = excluded.invalidated_reason,
                updated_at = CURRENT_TIMESTAMP
            """,
            (
                snap_id,
                job_id,
                new_hash,
                destination_url or "",
                resume_path or "",
                cover_letter_path or "",
                json.dumps(answers or {}),
                json.dumps(missing_fields or []),
                invalidated_reason,
            ),
        )
        conn.commit()
        return get_snapshot(job_id)
    finally:
        conn.close()


def get_snapshot(job_id):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM application_snapshots WHERE job_id = ?", (job_id,)).fetchone()
        if not row:
            return None
        d = dict(row)
        d["answers"] = json.loads(d.get("answers_json") or "{}")
        d["missing_fields"] = json.loads(d.get("missing_fields_json") or "[]")
        return d
    finally:
        conn.close()


def approve_snapshot(job_id, expected_hash=None):
    """Explicitly approves a REVIEW_PENDING snapshot if its immutable hash still matches."""
    snap = get_snapshot(job_id)
    if not snap:
        return {"success": False, "error": "No application snapshot found for job."}
    current_hash = compute_snapshot_hash(
        job_id,
        snap.get("destination_url", ""),
        snap.get("resume_path", ""),
        snap.get("cover_letter_path", ""),
        snap.get("answers", {}),
    )
    if current_hash != snap.get("snapshot_hash") or (expected_hash and expected_hash != current_hash):
        invalidate_approval(job_id, "Snapshot hash mismatch before approval.")
        return {"success": False, "error": "Snapshot changed since preparation; please re-review."}

    conn = get_connection()
    try:
        conn.execute(
            """
            UPDATE application_snapshots
            SET state = 'USER_APPROVED', approved_at = CURRENT_TIMESTAMP, invalidated_reason = '', updated_at = CURRENT_TIMESTAMP
            WHERE job_id = ?
            """,
            (job_id,),
        )
        conn.commit()
        return {"success": True, "snapshot": get_snapshot(job_id)}
    finally:
        conn.close()


def invalidate_approval(job_id, reason="Material change detected"):
    conn = get_connection()
    try:
        conn.execute(
            """
            UPDATE application_snapshots
            SET state = 'REVIEW_PENDING', approved_at = NULL, invalidated_reason = ?, updated_at = CURRENT_TIMESTAMP
            WHERE job_id = ?
            """,
            (reason, job_id),
        )
        conn.commit()
    finally:
        conn.close()


def verify_approval_before_submit(job_id):
    """Backend-enforced gate: blocks submission unless USER_APPROVED and hash is intact."""
    snap = get_snapshot(job_id)
    if not snap:
        return False, "No application snapshot exists."
    if snap.get("state") != "USER_APPROVED":
        return False, f"Approval required (current state: {snap.get('state')})."
    current_hash = compute_snapshot_hash(
        job_id,
        snap.get("destination_url", ""),
        snap.get("resume_path", ""),
        snap.get("cover_letter_path", ""),
        snap.get("answers", {}),
    )
    if current_hash != snap.get("snapshot_hash"):
        invalidate_approval(job_id, "Snapshot modified after approval; re-approval required.")
        return False, "Approval invalidated due to material change after approval."
    return True, "Approved"


def confirm_user_submission(job_id, proof_text="Confirmed by user", verified=False):
    """Records USER_SUBMITTED or SUBMISSION_VERIFIED only after approval gate passes."""
    ok, msg = verify_approval_before_submit(job_id)
    if not ok:
        return {"success": False, "error": msg}
    new_state = "SUBMISSION_VERIFIED" if verified else "USER_SUBMITTED"
    conn = get_connection()
    try:
        conn.execute(
            """
            UPDATE application_snapshots
            SET state = ?, submitted_at = CURRENT_TIMESTAMP, submission_proof = ?, updated_at = CURRENT_TIMESTAMP
            WHERE job_id = ?
            """,
            (new_state, proof_text or "", job_id),
        )
        conn.execute("UPDATE jobs SET status = 'Applied' WHERE id = ?", (job_id,))
        conn.commit()
        return {"success": True, "snapshot": get_snapshot(job_id)}
    finally:
        conn.close()
