import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from publish_quality import BASE, protected_runs, release_notes, stage
from quality_report import assemble, collect, read, write
from quality_results import clean, current_jobs, public_csv


class QualityTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.inputs = self.root / "inputs"
        self.site = self.root / "site"
        self.context = dict(version="v1", revision="a"*40, run=12, attempt=3, unitAttempt=2,
                            project="kafka-adapter:dev", coverageId="7", stages={"UI": "success"},
                            environment=dict.fromkeys(["ВремяЗапуска", "YAxUnit", "Vanessa Automation", "1С", "EDT"], "1"),
                            groups=["Справочники/Тест"], jobs={})
        for i, key in enumerate(("unit", "ui-0"), 1):
            self.context["jobs"][str(i)] = dict(name="Quality / " + ("Unit" if i == 1 else "UI / Справочники/Тест"),
                                               result="success", attempt=i+1)
            folder = self.inputs / ("test-results-2-" + key)
            folder.mkdir(parents=True)
            (folder / "check-run-id").write_text(str(i))
            (folder / "exit-code.txt").write_text("0")
            write(folder / "run.json", dict(run=12, revision="a"*40, attempt=i+1))
            write(folder / "allure/x-result.json", {
                "uuid": "id", "name": "Проверка", "historyId": "1", "status": "passed", "start": 2, "stop": 3,
                "labels": [{"name": "host", "value": "private"}],
                "parameters": [{"name": "Пароль", "value": "private"}]})
            (folder / "coverage").mkdir()
            (folder / "coverage/genericCoverage.xml").write_text(
                '<coverage version="1"><file path="src/Type/Obj/Module.bsl">'
                f'<lineToCover lineNumber="{i}" covered="true"/>'
                '<lineToCover lineNumber="4" covered="true"/>'
                '<lineToCover lineNumber="5" covered="false"/></file></coverage>')
        self.unit = self.inputs / "test-results-2-unit"
        self.ui = self.inputs / "test-results-2-ui-0"
        self.sonar = dict(analysis=dict(id="id", project="kafka-adapter:dev", coverageId="7",
                                        version="v1", revision="a"*40, date="today"),
                          metrics=dict(files=1, lines_to_cover=4, uncovered_lines=1, coverage=75, bugs=0,
                                       vulnerabilities=0, sqale_index=0, duplicated_lines_density=0,
                                       code_smells=0, security_hotspots=0),
                          files={"src/Type/Obj/Module.bsl": dict(lines_to_cover=4, uncovered_lines=1)},
                          errors=[], issues=[], rules={"r": {"name": "rule"}})

    def build(self):
        if self.sonar:
            write(self.inputs / "sonar-data/sonar.json", self.sonar)
        tests = collect(self.inputs, self.site, self.context, self.root / "xml")
        return assemble(self.inputs, self.site, self.context, tests)

    def test_merge_and_privacy(self):
        result = self.build()
        self.assertTrue(result["complete"], result["diagnostics"])
        self.assertEqual(len({t["id"] for t in result["tests"]}), 2)
        self.assertEqual(result["lines"], dict(unit=1, ui=1, both=1, miss=1))
        for file in self.site.rglob("*.json"):
            self.assertNotIn("private", file.read_text(encoding="utf-8"))
        self.assertNotIn("private", clean("Bearer private12345 token=private email@private.local"))
        self.assertNotIn(b"private", public_csv("Логин,Имя компьютера\nprivate,private".encode()))

    def test_redaction_does_not_merge_distinct_cases(self):
        for i in ("1", "2"):
            write(self.ui / f"allure/{i}-result.json", dict(uuid=i, historyId="token=private"+i,
                  name="test", status="passed"))
        report = self.build()
        self.assertEqual(report["counts"]["ui"], {"passed": 3})
        self.assertNotIn("private", str(report["tests"]))

    def test_bad_record_and_absent_sonar(self):
        write(self.ui / "allure/bad-result.json", {"uuid": ""})
        self.sonar = None
        self.context["stages"].update({"build": "failure", "unit": "skipped", "UI": "cancelled"})
        report = self.build()
        self.assertFalse(report["complete"])
        self.assertIsNone(report["analysis"])
        self.assertEqual(len(report["tests"]), 2)
        for key in ("failure", "skipped", "cancelled", "Allure"):
            self.assertIn(key, str(report["diagnostics"]))

    def test_missing_group_not_a_synthetic_test(self):
        self.context["groups"].append("Справочники/Пропущен")
        report = self.build()
        self.assertFalse(report["complete"])
        self.assertEqual(len(report["tests"]), 2)
        self.assertIn("ui-1", str(report["diagnostics"]))

    def test_reject_foreign_job_and_coverage(self):
        self.context["jobs"].pop("2")
        self.sonar["analysis"]["coverageId"] = "previous"
        report = self.build()
        self.assertFalse(report["complete"])
        self.assertFalse(report["counts"]["ui"])
        self.assertNotIn("coverage", report["metrics"])
        self.assertEqual(report["lines"]["ui"], 0)

    def test_same_history_retries_and_fixture(self):
        write(self.unit / "allure/retry-result.json", dict(uuid="older", historyId="1", name="first",
              status="failed", statusDetails={"trace": "failure trace"}, start=0, stop=1))
        write(self.ui / "allure/setup-container.json", dict(children=["id"], befores=[
            dict(name="prepare", steps=[dict(name="click", attachments=[dict(source="../../run.json")])])]))
        report = self.build()
        self.assertEqual(report["counts"]["unit"], {"passed": 1})
        self.assertEqual(sum(bool(t.get("retry")) for t in report["tests"]), 1)
        self.assertFalse(report["complete"])
        self.assertIn("failure trace", str(read(self.site / report["sources"][0]["details"])))
        self.assertIn("missing", str(read(self.site / report["sources"][1]["details"])))

    def test_reused_job_requires_original_check_and_matching_conclusion(self):
        job = dict(name="Quality / Unit", started_at="t", completed_at="u", conclusion="success")
        pages = [dict(jobs=[dict(job, run_attempt=1, id=1), dict(job, run_attempt=2, id=2)])]
        self.assertEqual(list(current_jobs(pages, 2)), ["1"])
        pages[0]["jobs"][-1]["conclusion"] = "cancelled"
        self.assertEqual(list(current_jobs(pages, 2)), ["2"])
        self.assertEqual(current_jobs(pages, 3), {})

    def test_release_links_and_retention(self):
        body = "Body\n\n## Отчеты релиза\n\n- [UI](" + BASE + "/1-1/allure-ui/)\n\n## Notes\ntext"
        text = release_notes(body, "11-10")
        self.assertEqual(text.count(BASE), 1)
        self.assertIn("## Notes\ntext", text)
        self.assertEqual(release_notes(text, "11-10"), text)
        with self.assertRaises(ValueError):
            release_notes(text, "11-2")
        self.assertEqual(protected_runs([[dict(id=11, body=body)]], 11), {"1-1"})
        for value in (None, [], [[{}]], [[dict(id=11, body=BASE + "/unknown/")]], [[dict(id=9, body=None)]]):
            self.assertIsNone(protected_runs(value, 11))
        storage = self.root / "storage"
        storage.mkdir()
        (storage / ".nojekyll").touch()
        for name in ("1-1", "9-9", "10-2", "10-10", "latest", "service"):
            (storage / name).mkdir()
            (storage / name / "index.html").touch()
        (storage / "latest/stale").touch()
        self.build()
        stage(storage, self.site, "12-3", 2, None)
        self.assertTrue((storage / "9-9").exists())
        self.assertFalse((storage / "latest/stale").exists())
        stage(storage, self.site, "12-3", 2, {"1-1"})
        self.assertEqual({p.name for p in storage.iterdir()}, {".nojekyll", "service", "latest", "1-1", "12-3", "10-10"})
        self.assertIn("12-3", (storage / "latest/index.html").read_text(encoding="utf-8"))
        (self.site / "extra").touch()
        with self.assertRaises(ValueError):
            stage(storage, self.site, "12-3", 1, set())

    def test_release_patch_only_after_pages_success(self):
        import publish_quality
        self.build()
        env = dict(GITHUB_RUN_ID="12", GITHUB_RUN_ATTEMPT="3", RELEASE_ID="1",
                   GITHUB_SHA=self.context["revision"], RELEASE_TAG="v1", GITHUB_OUTPUT=str(self.root/"out"))
        with patch.dict(os.environ, env), patch.object(sys, "argv", ["test", "confirm", "--site", str(self.site)]), \
                patch("publish_quality.api") as api, patch("publish_quality.wait_pages", side_effect=RuntimeError()):
            with self.assertRaises(RuntimeError):
                publish_quality.main()
            api.assert_not_called()
            self.assertFalse((self.root/"out").exists())

    def test_release_update_and_check_use_confirmed_immutable_url(self):
        import publish_quality
        self.build()
        href = BASE + "/12-3/"
        env = dict(GITHUB_RUN_ID="12", GITHUB_RUN_ATTEMPT="3", RELEASE_ID="1",
                   GITHUB_SHA=self.context["revision"], RELEASE_TAG="v1", GITHUB_OUTPUT=str(self.root/"out"),
                   GITHUB_STEP_SUMMARY=str(self.root/"summary"), PUBLISHED_URL=href)
        args = ["test", "confirm", "--site", str(self.site)]
        with patch.dict(os.environ, env), patch.object(sys, "argv", args), \
                patch("publish_quality.api") as api, patch("publish_quality.wait_pages") as verify:
            api.side_effect = [dict(tag_name="v1", draft=False, body="Notes"),
                               dict(body=release_notes("Notes", "12-3")), {}]
            publish_quality.main()
            verify.assert_called_once_with(self.site, href)
            self.assertEqual((self.root / "out").read_text().strip(), "url=" + href)
            args[1] = "check"
            self.assertEqual(publish_quality.main(), 0)
            self.assertEqual(api.call_args.kwargs["body"]["details_url"], href)
            self.assertEqual(api.call_args.kwargs["body"]["conclusion"], "success")
            self.assertIn(href, (self.root / "summary").read_text(encoding="utf-8"))

    def test_xml_and_analysis_mismatch_not_reported_as_success(self):
        self.sonar["metrics"]["lines_to_cover"] = 6
        self.sonar["files"]["src/Type/Obj/Module.bsl"]["uncovered_lines"] = 2
        report = self.build()
        self.assertFalse(report["complete"])
        self.assertIn("XML", str(report["diagnostics"]))

    def test_unavailable_stages_are_distinct_from_zero_issues(self):
        self.context["downloads"] = {"sonar": "failure"}
        report = self.build()
        self.assertIsNone(report["analysis"])
        self.assertEqual(report["metrics"], {})
        self.assertFalse(report["complete"])
