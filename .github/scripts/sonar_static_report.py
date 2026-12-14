#!/usr/bin/env python3
"""Read one completed analysis. Only the public, whole-project projection leaves this process."""

import argparse
import base64
import html
import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

from sonar_release_project import project_key

FILE_METRICS = """
    ncloc lines functions statements complexity cognitive_complexity coverage line_coverage
    lines_to_cover uncovered_lines branch_coverage conditions_to_cover uncovered_conditions
    duplicated_lines duplicated_blocks duplicated_lines_density bugs vulnerabilities
    code_smells violations sqale_index sqale_rating reliability_rating security_rating
    security_hotspots security_review_rating
""".split()
METRICS = FILE_METRICS + """
    files duplicated_files comment_lines comment_lines_density sqale_debt_ratio
    reliability_remediation_effort security_remediation_effort blocker_violations
    critical_violations major_violations minor_violations info_violations
    accepted_issues open_issues confirmed_issues reopened_issues security_hotspots_reviewed
""".split()
CLOSED = {"CLOSED", "RESOLVED", "FIXED", "FALSE_POSITIVE", "WONTFIX", "WONT_FIX", "REMOVED"}


class SonarError(ValueError):
    pass


def check_project(project):
    if project in {"kafka-adapter:rc", "kafka-adapter:dev"}:
        return
    if (os.getenv("GITHUB_ACTIONS") == "true" and os.getenv("GITHUB_EVENT_NAME") == "release"
            and os.getenv("GITHUB_REPOSITORY") == "ShadobaAI/kafka-adapter"
            and project == project_key("kafka-adapter", os.environ["SONAR_BRANCH_NAME"])):
        return
    raise SonarError("Не разрешён проект для экспорта")


class SonarClient:
    def __init__(self, base_url, project):
        check_project(project)
        self.url = base_url.rstrip("/")
        self.project = project
        self.auth = "Basic " + base64.b64encode((os.environ["SONARQUBE_TOKEN"] + ":").encode()).decode()
        self.errors = []

    def get(self, path, **params):
        url = f"{self.url}/api/{path}?{urllib.parse.urlencode(params)}"
        req = urllib.request.Request(url, headers={"Authorization": self.auth})
        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                return json.load(response)
        except (OSError, ValueError):
            # Neither URLs, server messages nor response bodies belong in the artifact.
            self.errors.append(path)
            return {}

    def paged(self, path, field, **params):
        items = []
        page = 1
        while True:
            data = self.get(path, p=page, ps=500, **params)
            batch = data.get(field, [])
            items.extend(batch)
            total = data.get("paging", {}).get("total", data.get("total"))
            if field not in data or total is None or (not batch and len(items) < total):
                self.errors.append(path)
                break
            if len(items) >= total:
                if len(items) != total:
                    self.errors.append(path)
                break
            page += 1
        return items


def verify_analysis(client, expected):
    analyses = client.get("project_analyses/search", project=client.project, ps=1).get("analyses")
    if not analyses or not all(expected.get(k) for k in ("id", "revision", "version")):
        raise SonarError("Не подтверждён анализ проекта")
    analysis = analyses[0]
    version = analysis.get("projectVersion") or next(
        (e.get("name") for e in analysis.get("events", []) if e.get("category") == "VERSION"), None)
    if (analysis.get("key"), analysis.get("revision"), version) != (
            expected["id"], expected["revision"], expected["version"]):
        raise SonarError("Анализ, ревизия или версия не соответствуют сборке")
    return analysis["date"]


def measures(component):
    return {m["metric"]: float(m["value"]) for m in component.get("measures", [])
            if m.get("metric") in METRICS and m.get("value") is not None}


def plain(value):
    text = re.sub(r"(?i)</?(?:br|p|div|h\d|tr|li|pre)\b[^>]*>", "\n", value or "")
    text = re.sub(r"<[^>]*>", " ", text)
    return "\n".join(line.strip() for line in html.unescape(text).splitlines() if line.strip())


def rule_info(rule):
    sections = [plain(s.get("content")) for s in rule.get("descriptionSections", [])]
    description = "\n".join(sections) or plain(rule.get("htmlDesc"))
    if not description:
        description = "\n".join(plain(rule.get(k)) for k in (
            "riskDescription", "vulnerabilityDescription", "fixRecommendations")).strip()
    return {"name": rule.get("name"), "description": description, "type": rule.get("type"),
            "severity": rule.get("severity"), "tags": rule.get("sysTags", []) + rule.get("tags", [])}


def is_open(item):
    return not any(str(item.get(k)).upper().replace("-", "_") in CLOSED
                   for k in ("status", "issueStatus", "resolution"))


def finding(item, project, hotspot=False):
    def location(obj):
        component = obj.get("component", "")
        if isinstance(component, dict):
            component = component.get("key", "")
        if component and component != project and not component.startswith(project + ":"):
            raise SonarError("Чужой компонент анализа")
        return {"path": component.removeprefix(project + ":") if component != project else "",
                "line": obj.get("line") or (obj.get("textRange") or {}).get("startLine")}

    result = {key: item[key] for key in ("key", "message", "effort", "status", "resolution",
              "creationDate", "updateDate", "securityCategory", "impacts", "tags") if key in item}
    result.update(location(item))
    result.update(type="HOTSPOT" if hotspot else item.get("type"),
                  rule=item.get("ruleKey") or item.get("rule"),
                  severity=item.get("vulnerabilityProbability") if hotspot else item.get("severity"))
    result["locations"] = [dict(location(loc), message=loc.get("msg")) for flow in item.get("flows", [])
                           for loc in flow.get("locations", [])]
    return result


def method_ranges(lines):
    # Retain declarations only. Do not copy source, markup, authors or SCM annotations.
    methods = []
    current = None
    for row in lines:
        text = plain(row.get("code"))
        match = re.match(r"(?i)^(?:async\s+|асинх\s+)?(?:procedure|function|процедура|функция)\s+(\w+)", text)
        if match:
            current = [row["line"], match[1]]
        elif current and re.match(r"(?i)^(?:endprocedure|endfunction|конецпроцедуры|конецфункции)\b", text):
            methods.append([*current, row["line"]])
            current = None
    return methods


def export(client, expected, coverage_id):
    project = client.project
    date = verify_analysis(client, expected)
    component = client.get("measures/component", component=project, metricKeys=",".join(METRICS)).get("component", {})
    if component and component.get("key") != project:
        raise SonarError("Не совпадает проект метрик")
    files = {}
    for file in client.paged("measures/component_tree", "components", component=project, qualifiers="FIL,UTS",
                             metricKeys=",".join(FILE_METRICS), s="path"):
        if file.get("language") != "bsl":
            continue
        if file["key"] != project + ":" + file["path"]:
            raise SonarError("Чужой файл в дереве метрик")
        files[file["path"]] = measures(file)

    issues = [finding(i, project) for i in client.paged("issues/search", "issues", componentKeys=project,
              languages="bsl", resolved="false", s="FILE_LINE", asc="true") if is_open(i)]
    rules = {}
    profiles = client.get("qualityprofiles/search", project=project, language="bsl").get("profiles", [])
    if not profiles:
        client.errors.append("qualityprofiles/search")
    for profile in profiles:
        for rule in client.paged("rules/search", "rules", qprofile=profile["key"], activation="true", languages="bsl"):
            rules[rule["key"]] = rule_info(rule)
    for key in sorted({i["rule"] for i in issues if i["rule"]}):
        if not rules.get(key, {}).get("description"):
            rules[key] = rule_info(client.get("rules/show", key=key).get("rule", {}))
    for hotspot in client.paged("hotspots/search", "hotspots", projectKey=project, onlyMine="false"):
        item = finding(hotspot, project, True)
        detail = client.get("hotspots/show", hotspot=item["key"])
        rule = detail.get("rule", {})
        if rule.get("key"):
            item["rule"] = rule["key"]
            rules[item["rule"]] = rule_info(rule)
        issues.append(item)
    methods = {}
    for path in files:
        rows = client.get("sources/lines", key=project + ":" + path, **{"from": 1, "to": int(files[path].get("lines", 0)) + 1})
        if "sources" not in rows:
            break
        methods[path] = method_ranges(rows["sources"])
    verify_analysis(client, expected)
    return dict(analysis=dict(expected, project=project, date=date, coverageId=coverage_id),
                metrics=measures(component), files=files, rules=rules, issues=issues,
                methods=methods, errors=sorted(set(client.errors)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("url", "project", "analysis", "coverage-id", "out"):
        parser.add_argument("--" + name, required=True)
    args = parser.parse_args()
    client = SonarClient(args.url, args.project)
    expected = dict(id=args.analysis, version=os.environ["RELEASE_TAG"], revision=os.environ["GITHUB_SHA"])
    result = export(client, expected, args.coverage_id)
    Path(args.out).write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    if result["errors"]:
        print("::error::Неполная выгрузка SonarQube: " + ", ".join(result["errors"]))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
