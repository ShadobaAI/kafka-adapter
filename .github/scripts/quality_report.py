#!/usr/bin/env python3
"""Build a static quality report from exact CI inputs or locally unpacked artifacts."""

import argparse
import hashlib
import json
import os
import re
import shutil
from collections import Counter
from pathlib import Path

from quality_results import area, clean, collect, current_jobs, read, write
from sonar_static_report import (METRICS, check_project, finding, is_open, measures, rule_info)
from sonar_release_project import project_key

TEMPLATE = Path(__file__).with_name("sonar-report-template")
URL = "https://github.com/ShadobaAI/kafka-adapter"
IDENTITY = ("run", "revision", "version")


def legacy_sonar(path, context):
    # Parse the old assignment as data, never evaluate artifact JavaScript.
    text = path.read_text(encoding="utf-8-sig").strip()
    prefix = "window.__SONAR_REPORT__ = "
    if not text.startswith(prefix):
        raise ValueError()
    snapshot = json.loads(text[len(prefix):].rstrip(";"))
    raw = snapshot["raw"]
    project = snapshot["meta"]["project"]
    current = raw["current_version_analysis"]
    if (project != context["project"] or raw["project"]["component"]["key"] != project
            or raw["project_measures"]["component"] != project or current["version"] != context["version"]):
        raise ValueError()
    analysis = dict(id=current["analysisKey"], date=current["date"], version=current["version"], project=project)
    if context.get("analysis") == current["analysisKey"] and context.get("analysisRevision") == context["revision"]:
        analysis["revision"] = context["revision"]
    errors = []
    if (snapshot.get("collection_errors") or snapshot.get("api_errors") or raw["file_measures"].get("errors")
            or raw["project_measures"].get("errors")):
        errors.append("В исходном экспорте отмечены ошибки")
    if "revision" not in analysis:
        errors.append("Ревизия анализа не подтверждена отдельно")
    issues = [finding(item, project) for item in raw["issues"]["items"] if is_open(item)]
    issues.extend(finding(item, project, True) for item in raw["hotspots"]["all"]["items"])
    rules = {r["key"]: rule_info(r) for profile in raw["profile_rules"].values() for r in profile["items"]}
    for key, r in raw["rules"].items():
        rules[key] = rule_info(r.get("rule", r))
    for value in raw.get("hotspot_details", {}).values():
        if isinstance(value, dict) and value.get("rule"):
            rule = value["rule"]
            rules[rule["key"]] = rule_info(rule)
    return dict(analysis=analysis, metrics=measures(raw["project_measures"]),
                files={f["path"]: measures(f) for f in raw["file_measures"]["items"]},
                issues=issues, rules=rules, errors=errors)


def load_analysis(inputs, context):
    path = inputs / "sonar-data/sonar.json"
    if context.get("downloads", {}).get("sonar", "success") != "success":
        raise ValueError()
    if not path.exists():
        return legacy_sonar(inputs / "sonar-static-report/assets/report-data.js", context)
    data = read(path)
    analysis = data["analysis"]
    if (not analysis.get("id") or not context.get("coverageId")
            or any(context[k] != analysis[k] for k in ("project", "version", "revision", "coverageId"))):
        raise ValueError()
    return data


def validate_inputs(results, root):
    """Only copy public assets referenced by the selected execution, including fixture attachments."""
    paths, test_ids, sources = set(), set(), set()
    errors = results["errors"]

    def visit(step):
        for attachment in step.get("attachments", []):
            if "href" not in attachment:
                continue
            path = attachment["href"]
            if not re.fullmatch(r"attachments/[0-9a-f]{64}\.(csv|png|jpe?g)", path):
                raise ValueError("Недопустимый путь вложения")
            file = root / path
            if (not file.is_file() or file.is_symlink() or
                    hashlib.sha256(file.read_bytes()).hexdigest() != file.stem):
                errors.append("Повреждено вложение " + file.name)
            else:
                paths.add(path)
        for key in ("before", "after", "steps"):
            for child in step.get(key, []):
                visit(child)

    for src in results["sources"]:
        name = src["name"]
        if not re.fullmatch(r"test-results-\d+-(unit|ui-\d+)", name) or name in sources:
            raise ValueError()
        sources.add(name)
        if "details" not in src:
            errors.append(name + " · нет детализации")
            continue
        if src["details"] != f"details/{name}.json":
            raise ValueError()
        path = root / src["details"]
        if not path.is_file() or path.is_symlink():
            errors.append(name + " · отсутствуют шаги")
            continue
        paths.add(src["details"])
        details = read(path)
        if src["records"] != len(details):
            errors.append(name + " · неполная детализация")
        for uid, item in details.items():
            test_ids.add(name + ":" + uid)
            visit(item)
    if len(test_ids) != len(results["tests"]) or test_ids != {test["id"] for test in results["tests"]}:
        errors.append("Несовпадение идентификаторов тестов и детализации")
    return paths


def prepare_files(coverage, sonar, errors):
    files = []
    for path in sorted(coverage.keys() | sonar.get("files", {}).keys()):
        if not re.fullmatch(r"src/[\w./ -]+\.bsl", path) or ".." in path.split("/"):
            raise ValueError("Некорректный путь модуля")
        obj = "/".join(path.split("/")[1:3])
        metrics = {k: v for k, v in sonar.get("files", {}).get(path, {}).items() if k in METRICS}
        rows = coverage.get(path, {})
        total = sum(map(len, rows.values()))
        missed = len(rows.get("miss", []))
        if sonar and (total != metrics.get("lines_to_cover", 0) or missed != metrics.get("uncovered_lines", 0)):
            errors.append("XML и метрики анализа расходятся · " + path)
        files.append(dict(path=path, object=obj, area=area(obj), rows=rows, metrics=metrics,
                          methods=sonar.get("methods", {}).get(path, [])))
    return files


def assemble(inputs, output, context, results):
    errors = list(results["errors"])
    for stage, status in context["stages"].items():
        if status != "success":
            errors.append(f"{stage} · {status}")
    for key, outcome in context.get("downloads", {}).items():
        if outcome != "success":
            errors.append(f"Загрузка {key} · {outcome}")
    if not context["stages"]:
        errors.append("Нет статусов заданий сборки")
    if not results["tests"]:
        errors.append("Ни один тест не подтверждён")
    sonar = {}
    try:
        sonar = load_analysis(inputs, context)
        if (not isinstance(sonar["issues"], list) or not isinstance(sonar["rules"], dict)
                or not isinstance(sonar["files"], dict) or not isinstance(sonar["metrics"], dict)
                or not all(isinstance(item, dict) and item.get("key") and item.get("type") for item in sonar["issues"])):
            raise ValueError()
        if not sonar["files"] or not sonar["metrics"].get("files") or not sonar["analysis"]["date"]:
            raise ValueError()
        errors.extend("SonarQube · " + item for item in sonar["errors"])
        files = prepare_files(results["coverage"], sonar, errors)
    except (OSError, KeyError, TypeError, ValueError, AttributeError):
        sonar = {}
        errors.append("Нет подтверждённой выгрузки SonarQube для этой сборки")
        files = prepare_files(results["coverage"], sonar, errors)
    metrics = {k: v for k, v in sonar.get("metrics", {}).items() if k in METRICS}
    totals = {k: sum(len(f["rows"].get(k, [])) for f in files) for k in ("miss", "unit", "ui", "both")}
    if not sum(totals.values()):
        errors.append("Нет данных покрытия")
    if sonar and (metrics.get("lines_to_cover") != sum(totals.values())
                  or metrics.get("uncovered_lines") != totals["miss"] or metrics.get("files") != len(files)):
        errors.append("Расхождение итогов XML и SonarQube")
    if sonar and any(k not in metrics for k in ("coverage", "bugs", "vulnerabilities", "sqale_index",
                                                "duplicated_lines_density", "code_smells", "security_hotspots")):
        errors.append("Неполный набор метрик проекта")
    if sonar:
        if not sonar["rules"]:
            errors.append("SonarQube · нет правил профиля")
        findings = [i for i in sonar["issues"] if i["type"] != "HOTSPOT"]
        if (len(findings) != metrics.get("violations", len(findings))
                or sum(i["type"] == "HOTSPOT" and i.get("status") == "TO_REVIEW"
                       for i in sonar["issues"]) != metrics.get("security_hotspots", 0)):
            errors.append("SonarQube · количество замечаний требует сверки")
        write(output / "rules.json", clean(sonar["rules"]))
    counts = {scope: dict(Counter(t["status"] for t in results["tests"]
                                  if not t.get("retry") and t["suite"] == scope)) for scope in ("unit", "ui")}
    if not all(counts.values()):
        errors.append("Отсутствуют результаты Unit или UI")
    if any(status != "passed" and n for suite in counts.values() for status, n in suite.items()):
        errors.append("Есть ошибки, пропущенные тесты или результаты без статуса")
    report = dict(schema=1, **{k: context[k] for k in (*IDENTITY, "attempt", "stages")},
                  ci=f'{URL}/actions/runs/{context["run"]}', artifacts=context.get("artifacts", {}),
                  environment=results["environment"], sources=results["sources"], counts=counts,
                  tests=results["tests"], lines=totals, files=files, metrics=metrics,
                  analysis=sonar.get("analysis"), issues=clean(sonar.get("issues", [])),
                  ruleCount=len(sonar.get("rules", {})), diagnostics=clean(list(dict.fromkeys(errors))),
                  complete=not errors)
    shutil.copytree(TEMPLATE, output, dirs_exist_ok=True)
    write(output / "report.json", report)
    return report


def ci_context():
    env = os.environ
    downloads = {"tests": env.get("TEST_DOWNLOAD"), "sonar": env.get("SONAR_DOWNLOAD")}
    artifacts = {name: int(env[key]) for name, key in (("quality-tests", "TESTS_ID"),
                 ("sonar-coverage-inputs", "COVERAGE_ID"), ("sonar-data", "SONAR_ID")) if env.get(key)}
    return dict(artifacts=artifacts, downloads=downloads, run=int(env["GITHUB_RUN_ID"]), attempt=int(env["GITHUB_RUN_ATTEMPT"]),
                version=env["RELEASE_TAG"], revision=env["GITHUB_SHA"],
                project=project_key("kafka-adapter", env["SONAR_BRANCH_NAME"]),
                stages=json.loads(env.get("STAGES", "{}")), coverageId=env.get("COVERAGE_ID"),
                unitAttempt=env.get("TEST_ATTEMPT"), groups=json.loads(env.get("UI_GROUPS") or "[]"),
                environment={"EDT": env.get("EDT_VERSION"), "ВремяЗапуска": env.get("REPORT_RUN_STARTED_AT"),
                             "YAxUnit": env.get("YAXUNIT_VERSION"), "Vanessa Automation": env.get("VANESSA_AUTOMATION_VERSION")})


def summary(report):
    rows = ["### Качество релиза", "", "| Тесты | Успешно | Ошибки | Пропущено | Всего |",
            "|---|---:|---:|---:|---:|"]
    for suite, counts in report["counts"].items():
        passed = counts.get("passed", 0)
        skipped = counts.get("skipped", 0)
        total = sum(counts.values())
        rows.append(f"| {suite.upper()} | {passed} | {total - passed - skipped} | {skipped} | {total or 'нет данных'} |")
    metrics = report["metrics"]
    rows += ["", f"Покрытие кода — {str(metrics['coverage']) + '%' if 'coverage' in metrics else 'нет данных'}.",
             "Все проверки подтверждены." if report["complete"] else "Есть ошибки или неполные данные."]
    rows += ["- " + line for line in report["diagnostics"][:12]]
    return "\n".join(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["collect", "build"])
    parser.add_argument("--inputs", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--context", type=Path, help="Local run identity, job and artifact metadata")
    parser.add_argument("--jobs", type=Path, help="All pages of GitHub Actions jobs")
    parser.add_argument("--xml", type=Path)
    args = parser.parse_args()
    output, inputs = args.out, args.inputs
    context = read(args.context) if args.context else ci_context()
    check_project(context["project"])
    if (not re.fullmatch("[0-9a-f]{40}", context["revision"]) or not context["version"]
            or not all(str(context[k]).isdecimal() and int(context[k]) > 0 for k in ("run", "attempt"))):
        parser.error("Неполные идентификаторы сборки")
    if any(p and p.exists() and any(p.iterdir()) for p in (output, args.xml)):
        parser.error("Выберите пустые каталоги вывода")
    if args.jobs:
        context["jobs"] = current_jobs(read(args.jobs), context["attempt"])
    if args.command == "collect":
        if not args.xml or not args.jobs:
            parser.error("collect requires --jobs and --xml")
        results = collect(inputs, output, context, args.xml)
        write(output / "tests.json", dict(results, **{k: context[k] for k in (*IDENTITY, "attempt")}))
        return 1 if results["errors"] else 0
    if args.context and not (inputs / "quality-tests/tests.json").exists():
        results = collect(inputs, output, context)
        validate_inputs(results, output)
    else:
        source = inputs / "quality-tests"
        try:
            if context.get("downloads", {}).get("tests", "success") != "success":
                raise ValueError()
            results = read(source / "tests.json")
            if any(context[k] != results[k] for k in IDENTITY) or results["attempt"] > context["attempt"]:
                raise ValueError()
            for path in validate_inputs(results, source):
                (output / path).parent.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(source / path, output / path)
        except (ValueError, KeyError, TypeError, OSError, AttributeError):
            results = dict(errors=["Не получен проверенный артефакт тестов"], sources=[], tests=[],
                           environment={}, coverage={})
    report = assemble(inputs, output, context, results)
    print(summary(report))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
