"""Convert Allure records and Generic Coverage XML to the public release dataset."""

import csv
import hashlib
import io
import json
import re
import shutil
from collections import Counter, defaultdict
from xml.etree import ElementTree

from prepare_allure_results import (get_label, environment_property, dbgs_platform_version,
                                    LABEL_TEST_ENGINE_VERSION, TEST_ENGINES)
from validate_coverage_report import validate_report

MASK = "[скрыто]"
PRIVATE = re.compile(
    r"(?i)\b(?:bearer|basic)\s+[\w+/=.-]{8,}|(?:gh[pousr]_|github_pat_|AKIA|xox[baprs]-|sk-)[\w-]{12,}"
    r"|\b(?:Администратор|Пользователь)Kafka\b|/N[\"']?\w+|(?<!\w)[\w.-]+:\d{4,5}\b"
    r"|eyJ[\w-]+\.[\w-]+\.[\w-]+|[\w.+-]+@[\w.-]+\.[\w-]+|(?:https?|sasl_ssl|tcp)://[^\s<>\"']+"
    r"|(?<![\d.])(?:10|127|192\.168|172\.(?:1[6-9]|2\d|3[01]))(?:\.\d{1,3}){2,3}\b"
    r"|(?:[a-z]:[\\/]users[\\/]|/(?:home|Users)/)[^\\/\s]+|\+7[ (.-]*\d(?:[ ().-]*\d){9}"
    r"|(?:password|passwd|authorization|apikey|api[_-]key|secret|token|пароль|токен|логин|user(?:name)?)"
    r"['\"]?\s*[:=]\s*['\"]?[^\s,;]+|-----BEGIN [\w ]*PRIVATE KEY-----[\s\S]*"
)
FIELD = re.compile(r"(?i)парол[ья]|логин|токен|password|token|secret|ключ.?доступа|адрес.?почты|email|"
                   r"имя компьютера|параметры строки запуска|username|authorization|api.?key")
STATUSES = ("passed", "failed", "broken", "skipped", "unknown")
GROUPS = {
    "Общий модуль": "CommonModules", "Справочник": "Catalogs", "Регистр сведений": "InformationRegisters",
    "Обработка": "DataProcessors", "Справочники": "Catalogs", "Обработки": "DataProcessors",
    "РегистрыСведений": "InformationRegisters",
}
AREAS = {
    "Отправка сообщений": ("Продюсеры", "ИсходящиеСообщения"),
    "Получение сообщений": ("Консьюмеры", "ВходящиеСообщения"),
    "Регистрация изменений": ("РегистрацияИзменений", "ОбработкаСобытий"),
    "Фоновые задания и очереди": ("ФоновыеОперации", "ОчередьПотоков", "ПозицииОпераций", "ХэшСуммы"),
    "Обмен в формате XDTO": ("ОбменДаннымиXDTO",),
    "Настройка и контроль": ("ПанельАдминистрирования", "Параметры", "Брокеры", "ФормаВыбора", "Использовать"),
    "Интеграция и API": ("Интеграция",),
}


def area(obj):
    name = obj.split("/")[-1].removeprefix("кфк")
    return next((title for title, prefixes in AREAS.items() if name.startswith(prefixes)), "Прочие функции")


def clean(value):
    if isinstance(value, str):
        value = value.replace("АдминистраторKafka", "[роль администратора]").replace(
            "ПользовательKafka", "[роль пользователя]")
        return PRIVATE.sub(MASK, value)
    if isinstance(value, list):
        return [clean(item) for item in value]
    if isinstance(value, dict):
        return {key: clean(item) for key, item in value.items() if item not in (None, "", [], {})}
    return value


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")


def public_csv(data):
    rows = csv.reader(io.StringIO(data.decode("utf-8-sig"), newline=""), strict=True)
    output = io.StringIO(newline="")
    writer = csv.writer(output, quoting=csv.QUOTE_ALL)
    hidden = set()
    for i, row in enumerate(rows):
        if i == 0:
            hidden = {j for j, v in enumerate(row) if FIELD.search(v)}
        for j, value in enumerate(row):
            if i and (j in hidden or (j and FIELD.search(row[0]))):
                value = MASK
            value = clean(value)
            if value.lstrip().startswith(("=", "+", "-", "@")):
                value = "'" + value
            row[j] = value
        writer.writerow(row)
    return output.getvalue().encode("utf-8-sig")


def attachment(item, parent, root, output, source, errors, approved):
    name = item["source"]
    path = parent / name
    if not path.is_file():
        path = root / name
    meta = {"name": str(item.get("name") or "Вложение"), "type": item.get("type")}
    if not path.resolve().is_relative_to(root.resolve()) or path.is_symlink() or not path.is_file():
        errors.append(source["name"] + " · отсутствует вложение")
        return dict(meta, missing=True)
    data = path.read_bytes()
    ext = path.suffix.lower()
    if ext == ".csv" and item.get("type") == "text/csv":
        data = public_csv(data)
    elif (ext not in {".png", ".jpg", ".jpeg"} or hashlib.sha256(data).hexdigest() not in approved
          or not data.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff"))):
        # Logs and unreviewed screenshots are accessible through the original CI job.
        source["restricted"] += 1
        return dict(meta, restricted=True)
    relative = "attachments/" + hashlib.sha256(data).hexdigest() + ext
    target = output / relative
    if not target.exists():
        target.parent.mkdir(exist_ok=True)
        target.write_bytes(data)
    source["attachments"] += 1
    return dict(meta, href=relative)


def detail(node, parent, attach):
    result = {k: node[k] for k in ("name", "status", "start", "stop", "description") if node.get(k) is not None}
    status = node.get("statusDetails") or {}
    result.update({k: status[k] for k in ("message", "trace", "flaky", "muted", "known") if status.get(k)})
    result["parameters"] = [
        {"name": p["name"], "value": MASK if p.get("mode") in ("hidden", "masked") or FIELD.search(p["name"])
         else str(p.get("value", ""))} for p in node.get("parameters", [])
    ]
    result["steps"] = [detail(s, parent, attach) for s in node.get("steps", [])]
    result["attachments"] = [attach(a, parent) for a in node.get("attachments", [])]
    return result


def metadata(labels, group):
    if group:
        kind, name = group.split("/")
        if not name.startswith("кфк"):
            name = "кфк" + name
    else:
        kind = get_label(labels, "epic") or "Другое"
        name = get_label(labels, "feature") or get_label(labels, "suite") or "Без объекта"
    return GROUPS.get(kind, kind) + "/" + name


def collect_suite(folder, output, source, group, errors, approved):
    root = folder / "allure"
    index, details = [], {}
    fixtures = defaultdict(lambda: {"before": [], "after": []})

    def attach(item, parent):
        return attachment(item, parent, root, output, source, errors, approved)

    for path in sorted(root.rglob("*-container.json")):
        try:
            container = read(path)
            for key, target in (("befores", "before"), ("afters", "after")):
                steps = [detail(step, path.parent, attach) for step in container.get(key, [])]
                for child in container.get("children", []):
                    fixtures[child][target].extend(steps)
        except (ValueError, KeyError, TypeError, AttributeError, OSError, csv.Error):
            errors.append(source["name"] + " · повреждён контекст Allure")

    suite = source["suite"]
    for path in sorted(root.rglob("*-result.json")):
        try:
            test = read(path)
            uid = test["uuid"]
            if not isinstance(uid, str) or not re.fullmatch(r"[\w.-]+", uid) or uid in details:
                raise ValueError()
            labels = test.get("labels", [])
            obj = metadata(labels, group)
            info = detail(test, path.parent, attach)
            for key in ("name", "start", "stop", "status"):
                info.pop(key, None)
            info.update(fixtures.pop(uid, {}))
            info["labels"] = [v for v in labels if v["name"] in ("story", "epic", "suite", "subSuite", "package")]
            if test.get("status") not in STATUSES or not isinstance(test.get("name"), str) or not test["name"]:
                errors.append(source["name"] + " · нет статуса или имени теста")
            entry = dict(id=source["name"] + ":" + uid, uuid=uid, source=source["name"], suite=suite,
                         object=obj, area=area(obj), name=test.get("name") or uid, fullName=test.get("fullName"),
                         tags=[v["value"] for v in labels if v["name"] == "tag"],
                         status=test["status"] if test.get("status") in STATUSES else "unknown",
                         start=test.get("start"), stop=test.get("stop"), historyId=test.get("historyId"),
                         testCaseId=test.get("testCaseId"), message=info.pop("message", None))
            if any(not isinstance(v, (int, float, type(None))) for v in (entry["start"], entry["stop"])):
                raise ValueError()
            public = clean(entry)
            # Distinct parameterized cases can have identical display text after redaction.
            history = entry.get("historyId")
            if history and public.get("historyId") != history:
                public["historyId"] = "sha256:" + hashlib.sha256(history.encode()).hexdigest()
            index.append(public)
            details[uid] = clean(info)
        except (ValueError, KeyError, TypeError, AttributeError, OSError, csv.Error):
            errors.append(source["name"] + " · повреждён результат Allure")
    if fixtures:
        errors.append(source["name"] + " · контекст без теста")
    if not index:
        errors.append(source["name"] + " · нет читаемых результатов")
    source["records"] = len(index)
    source["details"] = f'details/{source["name"]}.json'
    write(output / source["details"], details)
    return index


def mark_retries(tests):
    attempts = defaultdict(list)
    for t in tests:
        attempts[t["source"], t.get("historyId") or t["uuid"]].append(t)
    for group in attempts.values():
        if len(group) > 1:
            group.sort(key=lambda t: (t.get("stop", 0), t.get("start", 0), t["id"]))
            for i, t in enumerate(group):
                t["attempt"] = i + 1
                t["retry"] = i < len(group) - 1


def coverage(xml, suite, lines):
    validate_report(xml, allow_uncovered=suite == "ui")
    parsed = {}
    for file in ElementTree.parse(xml).findall("file"):
        path = file.get("path").replace("\\", "/")
        if not re.fullmatch(r"src/[\w./ -]+\.bsl", path) or ".." in path.split("/") or path in parsed:
            raise ValueError("Некорректный путь покрытия")
        parsed[path] = {int(line.get("lineNumber")): line.get("covered") == "true"
                        for line in file.findall("lineToCover")}
    for path, records in parsed.items():
        for number, hit in records.items():
            lines[path][number] |= (1 if suite == "unit" else 2) if hit else 0


def current_jobs(pages, attempt):
    # Reused jobs receive a new id but keep the timestamps of the original execution.
    by_name = defaultdict(list)
    for page in pages:
        for job in page["jobs"]:
            by_name[job["name"]].append(job)
    current = {}
    for name, jobs in by_name.items():
        latest = max(jobs, key=lambda j: (j["run_attempt"], j["id"]))
        if latest["run_attempt"] != attempt:
            continue
        if latest.get("started_at") and latest.get("completed_at"):
            latest = min((j for j in jobs if all(j[k] == latest[k] for k in (
                "started_at", "completed_at", "conclusion"))), key=lambda j: (j["run_attempt"], j["id"]))
        current[str(latest["id"])] = dict(name=name, result=latest["conclusion"], attempt=latest["run_attempt"])
    return current


def collect(inputs, output, context, xml_dir=None):
    output.mkdir(parents=True, exist_ok=True)
    env = dict(context.get("environment", {}))
    errors, sources, tests = [], [], []
    lines = defaultdict(lambda: defaultdict(int))
    groups = context.get("groups", [])
    if not isinstance(groups, list) or not all(isinstance(g, str) and re.fullmatch(r"[^/]+/[^/]+", g) for g in groups):
        raise ValueError("Некорректная матрица UI")
    if not groups:
        errors.append("Не получен состав матрицы UI")
    attempt = int(context.get("unitAttempt") or context["attempt"])
    jobs = context.get("jobs", {})
    for i, group in enumerate([None, *groups]):
        suite = "ui" if i else "unit"
        name = f"test-results-{attempt}-" + (f"ui-{i-1}" if i else "unit")
        folder = inputs / name
        source = dict(name=name, suite=suite, group=group, attachments=0, restricted=0, records=0,
                      artifact=context.get("artifacts", {}).get(name))
        sources.append(source)
        check = folder / "check-run-id"
        if not check.is_file():
            errors.append(name + " · нет артефакта или идентификатора задания")
            continue
        job_id = check.read_text(encoding="utf-8-sig").strip()
        job = jobs.get(job_id)
        identity = folder / "run.json"
        if xml_dir or identity.exists():
            try:
                meta = read(identity)
                if (any(str(meta[k]) != str(context[k]) for k in ("revision", "run"))
                        or not job or int(meta["attempt"]) != int(job["attempt"])):
                    raise ValueError()
            except (OSError, KeyError, TypeError, ValueError):
                errors.append(name + " · не подтверждена ревизия или попытка")
                continue
        suffix = " / UI / " + group if group else " / Unit"
        if (not job_id.isdecimal() or not job or not job["name"].endswith(suffix)
                or (not group and int(job["attempt"]) != attempt)):
            errors.append(name + " · результат другого задания или попытки исключён")
            continue
        source.update(job=job_id, result=job["result"], attempt=job["attempt"])
        exit_file = folder / "exit-code.txt"
        code = exit_file.read_text(encoding="utf-8-sig").strip() if exit_file.exists() else ""
        if job["result"] != "success" or code != "0":
            errors.append(name + " · выполнение не подтверждено")
        source["exit"] = int(code) if re.fullmatch(r"-?\d{1,8}", code) else None
        if not env.get("1С"):
            env["1С"] = (environment_property(folder / "allure/environment.properties", "ВерсияПлатформы")
                         or dbgs_platform_version(folder / "dbgs.log"))
        tests.extend(collect_suite(folder, output, source, group, errors, context.get("approvedImages", [])))
        xml = folder / "coverage/genericCoverage.xml"
        try:
            coverage(xml, suite, lines)
            source["coverage"] = True
            if xml_dir:
                xml_dir.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(xml, xml_dir / (name + ".xml"))
            else:
                duplicate = inputs / "sonar-coverage-inputs" / (name + ".xml")
                if not duplicate.is_file() or xml.read_bytes() != duplicate.read_bytes():
                    errors.append(name + " · XML не подтверждён входом анализа")
        except (ValueError, OSError, ElementTree.ParseError):
            errors.append(name + " · нет корректного XML покрытия")
    mark_retries(tests)
    for suite, engine in TEST_ENGINES.items():
        legacy = inputs / f"allure-{suite}-report"
        if not legacy.exists():
            continue
        try:
            summary = read(legacy / "summary.json")
            counts = Counter(t["status"] for t in tests if t["suite"] == suite and not t.get("retry"))
            expected = summary["stats"]
            if (summary["commitSha"] != context["revision"] or not summary["ciRunHref"].endswith("/" + str(context["run"]))
                    or expected["total"] != sum(counts.values()) or any(expected.get(k, 0) != counts[k] for k in STATUSES)):
                raise ValueError()
            values = {v["name"]: v["values"][0] for v in read(legacy / "widgets/allure_environment.json")}
            if values["Версия сборки"] != context["version"]:
                raise ValueError()
            record = read(next((legacy / "data/test-results").glob("*.json")))
            values[engine] = get_label(record["labels"], LABEL_TEST_ENGINE_VERSION)
            for name in ("1С", "EDT", "ВремяЗапуска", engine):
                if env.get(name) and env[name] != values[name]:
                    raise ValueError()
            env.update({k: values[k] for k in ("1С", "EDT", "ВремяЗапуска", engine)})
        except (ValueError, KeyError, TypeError, OSError, StopIteration, IndexError):
            errors.append(legacy.name + " · не удалось подтвердить сводку")
    if not xml_dir:
        expected = {s["name"] for s in sources if s.get("coverage")}
        actual = {p.stem for p in (inputs / "sonar-coverage-inputs").glob("*.xml")}
        if expected != actual:
            errors.append("Состав входных XML не совпадает с текущими заданиями")
    if not all(env.get(k) for k in ("1С", "EDT", "ВремяЗапуска", *TEST_ENGINES.values())):
        errors.append("Нет полных сведений о стенде")
    coverage_map = {path: {key: sorted(n for n, mask in rows.items() if mask == flag)
                           for flag, key in enumerate(("miss", "unit", "ui", "both"))}
                    for path, rows in lines.items() if rows}
    return dict(environment=clean(env), sources=clean(sources), tests=tests, coverage=coverage_map, errors=errors)
