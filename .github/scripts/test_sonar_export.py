import contextlib
import io
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, unquote, urlsplit

from sonar_release_project import main as resolve_project, project_key
from sonar_static_report import SonarError, check_project, export, method_ranges


class ProjectKeyTests(unittest.TestCase):
    def test_main_keeps_production_project(self):
        self.assertEqual(project_key("kafka-adapter", "main"), "kafka-adapter")

    def test_each_git_branch_has_a_distinct_valid_key(self):
        branches = ["main", "pre", "prerelease", "develop", "feature/report", "feature-report",
                    "feature_report", "feature:2Freport", "feature%2Freport", "feature/Report", "feature/отчёт"]
        keys = [project_key("kafka-adapter", branch) for branch in branches]
        self.assertEqual(len(keys), len(set(keys)))
        for branch, key in zip(branches[1:], keys[1:]):
            with self.subTest(branch=branch):
                self.assertRegex(key, r"^[A-Za-z0-9_.:-]+$")
                self.assertEqual(unquote(key.removeprefix("kafka-adapter:").replace(":", "%")), branch)
        self.assertEqual(project_key("kafka-adapter", "prerelease"), "kafka-adapter:prerelease")
        self.assertEqual(project_key("kafka-adapter", "feature/report"), "kafka-adapter:feature:2Freport")

    def test_empty_repository_or_branch_fails(self):
        for repository, branch in [("", "main"), ("project", "")]:
            with self.subTest(repository=repository, branch=branch), self.assertRaises(ValueError):
                project_key(repository, branch)

    def test_long_branches_use_bounded_stable_keys_in_separate_namespace(self):
        repository = "kafka-adapter"
        limit_branch = "a" * (400 - len(repository) - 1)
        self.assertEqual(len(project_key(repository, limit_branch)), 400)
        branches = [limit_branch + "a", "feature/" + "я" * 64, "feature/" + "Я" * 64]
        keys = [project_key(repository, branch) for branch in branches]
        self.assertEqual(len(set(keys)), len(branches))
        for branch, key in zip(branches, keys):
            with self.subTest(branch=branch):
                self.assertLessEqual(len(key), 400)
                self.assertRegex(key, r"^kafka-adapter::sha256:[0-9a-f]{64}$")
                self.assertEqual(project_key(repository, branch), key)

    def test_environment_and_dashboard_select_same_project_without_sonar_branch(self):
        env = {"SONAR_BASE_PROJECT_KEY": "kafka-adapter", "SONAR_BRANCH_NAME": "feature/a+b's",
               "SONAR_HOST_URL": "https://sonar.example/"}
        output = io.StringIO()
        with patch.dict("os.environ", env, clear=True), contextlib.redirect_stdout(output):
            resolve_project()
        values = dict(line.split("=", 1) for line in output.getvalue().splitlines())
        self.assertEqual(parse_qs(urlsplit(values["SONAR_DASHBOARD_URL"]).query), {"id": [values["SONAR_PROJECT_KEY"]]})
        self.assertEqual(values["SONAR_PROJECT_KEY"], project_key("kafka-adapter", env["SONAR_BRANCH_NAME"]))


class FakeClient:
    project = "kafka-adapter:dev"

    def __init__(self):
        self.errors = []
        self.requests = []
        self.analysis = ["first", "first"]

    def get(self, path, **params):
        self.requests.append((path, params))
        if path == "project_analyses/search":
            return {"analyses": [{"key": self.analysis.pop(0), "projectVersion": "1", "revision": "abc", "date": "now"}]}
        if path == "measures/component":
            return {"component": {"key": self.project, "measures": [{"metric": "coverage", "value": "0.0"},
                     {"metric": "new_lines", "value": "25"}, {"metric": "alert_status", "value": "ERROR"}]}}
        if path == "qualityprofiles/search":
            return {"profiles": [{"key": "profile"}]}
        if path == "sources/lines":
            return {"sources": []}
        if path == "hotspots/show":
            return {"rule": {"key": "hot", "riskDescription": "risk", "name": "Rule"}}
        raise AssertionError(path)

    def paged(self, path, field, **params):
        self.requests.append((path, params))
        component = self.project + ":src/demo.bsl"
        if field == "components":
            return [{"language": "bsl", "key": component, "path": "src/demo.bsl"}]
        if field == "issues":
            return [{"key": "open", "rule": "r", "component": component, "line": 5, "author": "private"},
                    {"key": "old", "status": "RESOLVED"}]
        if field == "hotspots":
            return [{"key": "risk", "component": component, "status": "TO_REVIEW", "author": "private"}]
        if field == "rules":
            return [{"key": "r", "name": "Rule", "htmlDesc": "<b>message</b>"}]
        raise AssertionError(path)


class ExportTests(unittest.TestCase):
    expected = {"id": "first", "version": "1", "revision": "abc"}

    def test_only_whole_project_and_public_fields(self):
        client = FakeClient()
        result = export(client, self.expected, "17")
        for text in ("new_", "baseline", "period", "private", "alert_status", "qualitygate"):
            self.assertNotIn(text, str(result).lower() + str(client.requests).lower())
        self.assertEqual(result["metrics"], {"coverage": 0.0})
        self.assertEqual([i["key"] for i in result["issues"]], ["open", "risk"])
        self.assertEqual(result["rules"]["hot"]["description"], "risk")
        self.assertEqual(result["rules"]["r"]["description"], "message")

    def test_concurrent_analysis_fails_closed(self):
        client = FakeClient()
        client.analysis[-1] = "later"
        with self.assertRaises(SonarError):
            export(client, self.expected, "17")

    def test_no_implicit_project(self):
        with patch.dict("os.environ", {}, clear=True):
            for value in ("", "kafka-adapter", "other:rc"):
                with self.assertRaises(SonarError):
                    check_project(value)

    def test_method_metadata_only(self):
        rows = [{"line": 3, "code": "<span>Процедура</span> Тест()"},
                {"line": 4, "code": "private"}, {"line": 5, "code": "КонецПроцедуры"}]
        self.assertEqual(method_ranges(rows), [[3, "Тест", 5]])
