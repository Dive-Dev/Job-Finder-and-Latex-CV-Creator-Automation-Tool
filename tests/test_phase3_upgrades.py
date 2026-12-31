import os
import tempfile
import unittest

import app as flask_app
from ai.fact_validator import build_verified_kb, validate_tailored_bullets, score_job_with_eligibility
from browser_agent.approval_manager import (
    prepare_review_snapshot,
    approve_snapshot,
    verify_approval_before_submit,
    confirm_user_submission,
)
from browser_agent.form_inspector import map_fields_to_verified_kb
from browser_agent.session_manager import inspect_page_gate
from latex.pdf_compiler import validate_pdf_ats
from sheets import local_db


class Phase3UpgradeTests(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.orig_db_path = local_db.DB_PATH
        local_db.DB_PATH = os.path.join(self.tmpdir.name, "phase3_test.db")
        local_db.init_db()
        flask_app.app.config["TESTING"] = True
        self.client = flask_app.app.test_client()

    def tearDown(self):
        local_db.DB_PATH = self.orig_db_path
        self.tmpdir.cleanup()

    def test_fact_validator_rejects_fabricated_metrics_and_company(self):
        profile = {
            "name": "Test Candidate",
            "skills": {"Languages": ["Python", "SQL"]},
            "experience": [
                {
                    "company": "Acme Corp",
                    "role": "Backend Engineer",
                    "dates": "2023-2025",
                    "bullets": ["Built REST APIs in Python handling 1000 requests per minute."],
                }
            ],
        }
        kb = build_verified_kb(profile)
        fabricated = [
            {
                "company": "FakeCorp",
                "role": "Backend Engineer",
                "dates": "2023-2025",
                "bullets": ["Reduced latency by 99% using Kubernetes."],
            }
        ]
        res = validate_tailored_bullets(profile["experience"], fabricated, kb)
        self.assertFalse(res["valid"])
        self.assertGreaterEqual(len(res["violations"]), 2)
        # Sanitized output falls back to original bullet
        self.assertEqual(res["sanitized_experience"][0]["company"], "Acme Corp")
        self.assertIn("1000", res["sanitized_experience"][0]["bullets"][0])

    def test_eligibility_hard_gate_rejects_no_sponsorship(self):
        profile = {"skills": {"Languages": ["Python"]}, "location": "Bengaluru, India"}
        job = {
            "title": "Python Developer",
            "location": "Berlin, Germany",
            "skills": ["Python"],
            "description": "Must be local. No visa sponsorship available.",
        }
        res = score_job_with_eligibility(profile, job, {"require_sponsorship": True})
        self.assertFalse(res["eligible"])
        self.assertTrue(any("sponsorship" in r.lower() for r in res["reasons"]))

    def test_approval_snapshot_gate_and_invalidation(self):
        local_db.save_job({
            "id": "job-approval-1",
            "title": "AI Engineer",
            "company": "DeepL",
            "location": "Cologne, Germany",
            "job_url": "https://boards.greenhouse.io/deepl/jobs/1",
        })
        snap = prepare_review_snapshot(
            job_id="job-approval-1",
            destination_url="https://boards.greenhouse.io/deepl/jobs/1",
            answers={"Email": "candidate@example.com"},
        )
        self.assertEqual(snap["state"], "REVIEW_PENDING")

        # Cannot submit before approval
        ok, _ = verify_approval_before_submit("job-approval-1")
        self.assertFalse(ok)
        res_unapproved = self.client.post("/api/approval/confirm-submit/job-approval-1", json={})
        self.assertEqual(res_unapproved.status_code, 403)

        # Approve snapshot
        app_res = self.client.post("/api/approval/approve/job-approval-1", json={"snapshot_hash": snap["snapshot_hash"]})
        self.assertEqual(app_res.status_code, 200)
        self.assertEqual(app_res.get_json()["snapshot"]["state"], "USER_APPROVED")

        # Material change invalidates prior approval
        updated = prepare_review_snapshot(
            job_id="job-approval-1",
            destination_url="https://boards.greenhouse.io/deepl/jobs/1",
            answers={"Email": "changed@example.com"},
        )
        self.assertEqual(updated["state"], "REVIEW_PENDING")
        self.assertIn("invalidated", updated["invalidated_reason"].lower())

        # Re-approve and confirm user submission
        approve_snapshot("job-approval-1")
        sub_res = confirm_user_submission("job-approval-1", proof_text="Submitted by user", verified=True)
        self.assertTrue(sub_res["success"])
        self.assertEqual(sub_res["snapshot"]["state"], "SUBMISSION_VERIFIED")

    def test_form_inspector_never_fabricates_sensitive_declarations(self):
        kb = build_verified_kb({"name": "Asha Rao", "email": "asha@example.com"})
        fields = [
            {"name": "full_name", "label": "Full Name", "required": True},
            {"name": "sponsorship", "label": "Do you require visa sponsorship?", "required": True},
            {"name": "salary", "label": "Expected Salary", "required": True},
        ]
        prepared, missing = map_fields_to_verified_kb(fields, kb)
        self.assertEqual(prepared["Full Name"], "Asha Rao")
        self.assertEqual(len(missing), 2)

    def test_session_manager_detects_captcha_and_login_gates(self):
        gate = inspect_page_gate(url="https://example.com/apply", page_text="Please complete reCAPTCHA to continue")
        self.assertTrue(gate["blocked"])
        self.assertEqual(gate["gate_type"], "challenge_or_captcha")

    def test_pdf_ats_validator_rejects_missing_file(self):
        res = validate_pdf_ats(os.path.join(self.tmpdir.name, "missing.pdf"))
        self.assertFalse(res["valid"])

    def test_analytics_and_durable_checkpoint_endpoints(self):
        local_db.save_agent_run_checkpoint("run-123", "running", phase="2/6", progress=40)
        run_resp = self.client.get("/api/agent/runs/latest")
        self.assertEqual(run_resp.status_code, 200)
        self.assertEqual(run_resp.get_json()["run"]["run_id"], "run-123")

        ana_resp = self.client.get("/api/analytics/overview")
        self.assertEqual(ana_resp.status_code, 200)
        self.assertIn("total_jobs", ana_resp.get_json()["analytics"])


if __name__ == "__main__":
    unittest.main()
