import os
import sqlite3
import tempfile
import unittest

import app as flask_app
from sheets import local_db
from latex.cv_generator import escape_latex


class Phase2SecurityAndApiTests(unittest.TestCase):
    def setUp(self):
        flask_app.app.config["TESTING"] = True
        self.client = flask_app.app.test_client()

    def test_health_endpoint_checks_db(self):
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["database"], "connected")
        self.assertIn(data["local_llm"]["status"], ("online", "offline"))

    def test_method_not_allowed_not_masked_as_500(self):
        resp = self.client.delete("/api/health")
        self.assertEqual(resp.status_code, 405)

    def test_email_send_blocks_path_traversal(self):
        resp = self.client.post(
            "/api/email/send",
            json={
                "recipient_email": "test@example.com",
                "subject": "Test",
                "body": "Hello",
                "attachment_filename": "../.env",
            },
        )
        self.assertEqual(resp.status_code, 400)
        data = resp.get_json()
        self.assertFalse(data["success"])

    def test_settings_rejects_newline_injection(self):
        resp = self.client.post(
            "/api/settings",
            json={"google_sheet_name": "MySheet\nEVIL_VAR=pwned"},
        )
        self.assertEqual(resp.status_code, 400)
        data = resp.get_json()
        self.assertFalse(data["success"])

    def test_settings_ignores_cookie_fields(self):
        resp = self.client.post(
            "/api/settings",
            json={"linkedin_cookie": "secret", "li_at": "secret"},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["updated_keys"], [])


class Phase2DatabaseTests(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.orig_db_path = local_db.DB_PATH
        local_db.DB_PATH = os.path.join(self.tmpdir.name, "test_jobs.db")
        local_db.init_db()

    def tearDown(self):
        local_db.DB_PATH = self.orig_db_path
        self.tmpdir.cleanup()

    def test_parse_complex_query_country_and_or(self):
        sql, params = local_db.parse_complex_query("country:Germany role:Engineer Python OR Go")
        self.assertIsNotNone(sql)
        self.assertEqual(sql.count("?"), len(params))
        self.assertIn(" OR ", sql)

    def test_country_query_executes_without_programming_error(self):
        local_db.save_job({
            "title": "Python Backend Engineer",
            "company": "N26",
            "location": "Berlin, Germany",
            "job_url": "https://example.com/jobs/1",
            "description": "Build banking APIs in Germany",
            "status": "Wishlist",
        })
        results = local_db.get_all_jobs(search="country:Germany")
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["company"], "N26")

    def test_deduplicate_preserves_merged_description_and_career_url(self):
        local_db.save_job({
            "id": "job-1",
            "title": "Software Engineer",
            "company": "Razorpay",
            "location": "Bengaluru",
            "job_url": "https://razorpay.com/jobs/1",
            "description": "",
            "career_page_url": "",
            "status": "Applied",
        })
        # Insert duplicate row directly to simulate legacy/unmerged DB records
        conn = local_db.get_connection()
        try:
            conn.execute(
                """
                INSERT INTO jobs (id, title, company, location, job_url, description, career_page_url, status, canonical_key)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "job-2",
                    "Software Engineer",
                    "Razorpay",
                    "Bengaluru",
                    "https://razorpay.com/jobs/2",
                    "Full JD text preserved",
                    "https://razorpay.com/jobs/",
                    "Wishlist",
                    "razorpay::software engineer",
                ),
            )
            conn.commit()
        finally:
            conn.close()
        res = local_db.deduplicate_all_jobs()
        self.assertEqual(res["removed_duplicates_count"], 1)
        remaining = local_db.get_all_jobs()
        self.assertEqual(len(remaining), 1)
        self.assertEqual(remaining[0]["description"], "Full JD text preserved")
        self.assertEqual(remaining[0]["career_page_url"], "https://razorpay.com/jobs/")

    def test_backup_database_creates_valid_sqlite_copy(self):
        local_db.save_job({
            "title": "AI Engineer",
            "company": "DeepL",
            "location": "Cologne, Germany",
            "job_url": "https://deepl.com/jobs/1",
        })
        backup_path = local_db.backup_database(os.path.join(self.tmpdir.name, "backups"))
        self.assertTrue(os.path.exists(backup_path))
        conn = sqlite3.connect(backup_path)
        count = conn.execute("SELECT COUNT(*) FROM jobs").fetchone()[0]
        conn.close()
        self.assertEqual(count, 1)


class Phase2LatexTests(unittest.TestCase):
    def test_escape_latex_special_chars(self):
        escaped = escape_latex("100% R&D #1_test $50")
        self.assertIn(r"\%", escaped)
        self.assertIn(r"\&", escaped)
        self.assertIn(r"\#", escaped)
        self.assertIn(r"\_", escaped)
        self.assertIn(r"\$", escaped)


if __name__ == "__main__":
    unittest.main()
