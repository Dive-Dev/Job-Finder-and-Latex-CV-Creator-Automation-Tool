import os
import tempfile
import time
import unittest

import app as flask_app
from ai.fact_validator import score_job_with_eligibility
from browser_agent.approval_manager import approve_snapshot, prepare_review_snapshot
from browser_agent.job_search_agent import select_adapter_for_url
from sheets import local_db


class Phase4LoadAndAdapterTests(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.orig_db_path = local_db.DB_PATH
        local_db.DB_PATH = os.path.join(self.tmpdir.name, "phase4_load.db")
        local_db.init_db()
        flask_app.app.config["TESTING"] = True
        self.client = flask_app.app.test_client()

    def tearDown(self):
        local_db.DB_PATH = self.orig_db_path
        self.tmpdir.cleanup()

    def test_all_8_platform_adapters_route_correctly(self):
        cases = {
            "https://boards.greenhouse.io/razorpay/jobs/123": "greenhouse",
            "https://jobs.lever.co/freshworks/abc": "lever",
            "https://jobs.ashbyhq.com/deepl/xyz": "ashby",
            "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite": "workday",
            "https://www.linkedin.com/jobs/view/12345": "linkedin",
            "https://www.naukri.com/job-listings-123": "naukri",
            "https://de.indeed.com/viewjob?jk=abc": "indeed",
            "https://wellfound.com/jobs/123": "wellfound",
        }
        for url, expected in cases.items():
            adapter = select_adapter_for_url(url)
            self.assertIsNotNone(adapter, f"No adapter matched {url}")
            self.assertEqual(adapter.platform_name, expected)

    def test_browser_agent_control_endpoints(self):
        st = self.client.get("/api/browser-agent/status")
        self.assertEqual(st.status_code, 200)
        data = st.get_json()["status"]
        self.assertEqual(len(data["adapters"]), 8)

        self.assertEqual(self.client.post("/api/browser-agent/pause").status_code, 200)
        self.assertTrue(self.client.get("/api/browser-agent/status").get_json()["status"]["paused"])
        self.assertEqual(self.client.post("/api/browser-agent/resume").status_code, 200)
        self.assertEqual(self.client.post("/api/browser-agent/stop").status_code, 200)

    def test_load_150_jobs_ingestion_scoring_and_25_approvals(self):
        profile = {
            "name": "Test Candidate",
            "location": "Bengaluru, India",
            "skills": {"Languages": ["Python", "SQL", "FastAPI", "Docker"]},
            "experience": [{"company": "Acme", "role": "AI Engineer", "dates": "2023-2025", "bullets": ["Built Python APIs."]}],
        }
        jobs = []
        for i in range(150):
            loc = "Bengaluru, India" if i % 2 == 0 else "Berlin, Germany"
            jobs.append({
                "id": f"load-job-{i}",
                "title": f"AI Engineer {i}",
                "company": f"Company{i}",
                "location": loc,
                "job_url": f"https://boards.greenhouse.io/company{i}/jobs/{i}",
                "skills": ["Python", "SQL", "Docker"],
                "description": f"AI Engineer role {i} in {loc} using Python and SQL.",
                "status": "Wishlist",
            })

        t0 = time.perf_counter()
        res = local_db.save_jobs_batch(jobs)
        self.assertEqual(res["new_count"], 150)

        scored = []
        for j in jobs:
            ev = score_job_with_eligibility(profile, j, {"target_roles": "AI Engineer", "min_match_threshold": 60})
            if ev["eligible"]:
                scored.append((ev["score"], j))

        self.assertEqual(len(scored), 150)

        for _, j in scored[:25]:
            snap = prepare_review_snapshot(j["id"], j["job_url"], answers={"Name": "Test Candidate"})
            self.assertEqual(snap["state"], "REVIEW_PENDING")
            app_res = approve_snapshot(j["id"], expected_hash=snap["snapshot_hash"])
            self.assertTrue(app_res["success"])

        elapsed = time.perf_counter() - t0
        self.assertLess(elapsed, 15.0)
        ana = local_db.get_analytics_overview()
        self.assertEqual(ana["total_jobs"], 150)
        self.assertEqual(ana["snapshots_by_state"]["USER_APPROVED"], 25)

    def test_fill_approved_form_enforces_gate_and_fills_verified_fields(self):
        from browser_agent.application_assistant import fill_approved_form_on_page
        from browser_agent.browser_manager import BrowserManager
        local_db.save_job({
            "id": "job-fill-1",
            "title": "Python Developer",
            "company": "Razorpay",
            "location": "Bengaluru, India",
            "job_url": "https://boards.greenhouse.io/razorpay/jobs/1",
        })
        snap = prepare_review_snapshot(
            "job-fill-1",
            "https://boards.greenhouse.io/razorpay/jobs/1",
            answers={"Full Name": "Asha Rao", "Email": "asha@example.com"},
        )
        # Blocked before approval
        blocked_resp = self.client.post("/api/browser-agent/fill/job-fill-1")
        self.assertEqual(blocked_resp.status_code, 403)

        approve_snapshot("job-fill-1", expected_hash=snap["snapshot_hash"])
        d = tempfile.TemporaryDirectory()
        mgr = BrowserManager(profile_dir=d.name, headless=True)
        try:
            page = mgr.new_page()
            page.set_content('<form><input name="full_name" aria-label="Full Name" /><input name="email" aria-label="Email" /><button type="submit">Submit</button></form>')
            res = fill_approved_form_on_page(page, "job-fill-1")
            self.assertTrue(res["success"])
            self.assertFalse(res["submitted"])
            self.assertEqual(page.locator("input[name='full_name']").input_value(), "Asha Rao")
            self.assertEqual(page.locator("input[name='email']").input_value(), "asha@example.com")
        finally:
            mgr.stop()
            d.cleanup()


if __name__ == "__main__":
    unittest.main()
