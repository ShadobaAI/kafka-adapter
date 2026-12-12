#!/usr/bin/env python3
"""Stage a Pages tree, and update the release only after verifying its public snapshot."""

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import time
import urllib.parse
import urllib.request
from pathlib import Path

from quality_report import read, summary

BASE = "https://shadobaai.github.io/kafka-adapter-tests-reports"
RUN = re.compile(r"[1-9][0-9]*-[1-9][0-9]*")
LINK = re.compile(r"kafka-adapter-tests-reports/(\d+-\d+)(?=[/?#\s)>]|$)", re.I)
MARKER = "## Отчёт качества"
OWNED = re.compile(
    r"(?m)^## (?:Отч[её]ты релиза|Отч[её]т тестирования|Test report|Отчёт качества)[ \t]*\n"
    r"(?:[ \t]*\n|(?:- )?\[[^\n]*?\]\(https://shadobaai\.github\.io/kafka-adapter-tests-reports/[^\n)]*\)[ \t]*(?:\n|$))*"
)


def run_key(name):
    if not RUN.fullmatch(name):
        raise ValueError("Invalid run directory")
    return tuple(map(int, name.split("-")))


def protected_runs(pages, current_id):
    """Fail closed on unavailable, partial or ambiguous release data."""
    found, ids = set(), set()
    if not isinstance(pages, list) or not pages:
        return None
    for i, page in enumerate(pages):
        if not isinstance(page, list) or not page or (i < len(pages)-1 and len(page) != 100):
            return None
        for release in page:
            if (not isinstance(release, dict) or type(release.get("id")) is not int
                    or release["id"] in ids or "body" not in release):
                return None
            ids.add(release["id"])
            body = release["body"]
            if body is None:
                continue
            if not isinstance(body, str):
                return None
            decoded = urllib.parse.unquote(body)
            found.update(LINK.findall(decoded))
            # Also protect relative links. Unexpected URL schemes/aliases cannot prove absence.
            found.update(re.findall(r"(?<!\d)(\d+-\d+)(?=/)", decoded))
            rest = LINK.sub("", decoded)
            if re.search(r"kafka-adapter-tests-reports/(?!latest(?:/|$))", rest, re.I):
                return None
    return found if current_id in ids else None


def release_notes(body, name):
    key = run_key(name)
    body = body.replace("\r\n", "\n")
    for block in OWNED.finditer(body):
        if any(run_key(other) > key for other in LINK.findall(block[0])):
            raise ValueError("A newer report is already linked")
    body = OWNED.sub("", body).rstrip()
    section = f"{MARKER}\n\n[Единый отчёт качества Kafka Adapter]({BASE}/{name}/)\n"
    return (body + "\n\n" if body else "") + section


def inventory(root):
    return {p.relative_to(root): hashlib.sha256(p.read_bytes()).digest()
            for p in root.rglob("*") if p.is_file()}


def stage(storage, site, name, keep, protected):
    run_key(name)
    storage = storage.resolve(strict=True)
    if keep < 1 or not (storage / ".nojekyll").is_file() or not (site / "index.html").is_file():
        raise ValueError("Invalid storage, report or retention limit")
    report = read(site / "report.json")
    if name != f'{report["run"]}-{report["attempt"]}':
        raise ValueError("Wrong run")
    target = storage / name
    latest = storage / "latest"
    if any(p.is_symlink() for p in [latest, target, *site.rglob("*")]):
        raise ValueError("Symlink in managed paths")
    if target.exists():
        if inventory(site) != inventory(target):
            raise ValueError("A different snapshot already exists for this attempt")
    else:
        shutil.copytree(site, target)
    runs = sorted((p.name for p in storage.iterdir() if RUN.fullmatch(p.name) and not p.is_symlink()
                   and p.is_dir() and (p / "index.html").is_file()), key=run_key, reverse=True)
    if name == runs[0]:
        if latest.exists():
            shutil.rmtree(latest)
        latest.mkdir()
        (latest / "index.html").write_text(
            '<!doctype html><html lang="ru"><meta charset="utf-8"><title>Качество Kafka Adapter</title>'
            f'<script>location.replace("../{name}/"+location.search+location.hash)</script>'
            f'<a href="../{name}/">Отчёт качества · {name}</a></html>', encoding="utf-8")
    if protected is None:
        print("::warning::Ссылки из релизов не подтверждены. Очистка пропущена.")
        return
    for old in runs[keep:]:
        if old != name and old not in protected:
            shutil.rmtree(storage / old)


def api(path, *, method="GET", body=None, pages=False):
    args = ["gh", "api", f'repos/{os.environ["GITHUB_REPOSITORY"]}/{path}', "--method", method]
    if pages:
        args += ["--paginate", "--slurp"]
    if body is not None:
        args += ["--input", "-"]
    result = subprocess.run(args, input=json.dumps(body).encode() if body is not None else None,
                            stdout=subprocess.PIPE, check=True)
    return json.loads(result.stdout)


def wait_pages(site, url):
    # The push alone does not mean that Pages has deployed this run.
    expected = {p: (site / p).read_bytes() for p in ("report.json", "index.html")}
    for attempt in range(30):
        try:
            if all(urllib.request.urlopen(url + p, timeout=10).read() == blob for p, blob in expected.items()):
                return
        except OSError:
            pass
        if attempt < 29:
            time.sleep(10)
    raise RuntimeError("GitHub Pages did not serve this snapshot")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["stage", "confirm", "check"])
    parser.add_argument("--site", type=Path, required=True)
    parser.add_argument("--storage", type=Path)
    args = parser.parse_args()
    env = os.environ
    name = f'{env["GITHUB_RUN_ID"]}-{env["GITHUB_RUN_ATTEMPT"]}'
    release_id = int(env["RELEASE_ID"])
    site = args.site
    report = read(site / "report.json")
    if (name != f'{report["run"]}-{report["attempt"]}' or report["revision"] != env["GITHUB_SHA"]
            or report["version"] != env["RELEASE_TAG"]):
        raise ValueError("Unexpected report identity")
    href = f"{BASE}/{name}/"
    if args.command == "stage":
        try:
            refs = protected_runs(api("releases?per_page=100", pages=True), release_id)
        except (subprocess.CalledProcessError, ValueError, OSError):
            refs = None
        stage(args.storage, site, name, int(env["TEST_REPORTS_KEEP_RUNS"]), refs)
    elif args.command == "confirm":
        wait_pages(site, href)
        release = api(f"releases/{release_id}")
        if release.get("tag_name") != report["version"] or release["draft"]:
            raise ValueError("Release changed during publication")
        updated = release_notes(release["body"] or "", name)
        if updated != release["body"]:
            result = api(f"releases/{release_id}", method="PATCH", body={"body": updated})
            if result.get("body", "").strip() != updated.strip():
                raise RuntimeError("Release link was not saved")
        with open(env["GITHUB_OUTPUT"], "a", encoding="utf-8") as file:
            print("url=" + href, file=file)
    else:
        published = env.get("PUBLISHED_URL") == href
        success = published and report["complete"]
        body = summary(report)
        body += "\n\n" + (f"[Единый отчёт качества]({href})" if published else "Публикация не подтверждена.")
        with open(env["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as file:
            print(body, file=file)
        api("check-runs", method="POST", body={
            "name": "Качество релиза", "head_sha": report["revision"], "status": "completed",
            "details_url": href if published else report["ci"], "external_id": name,
            "conclusion": "success" if success else "failure",
            "output": {"title": "Проверки завершены" if success else "Ошибки или неполные данные", "summary": body},
        })
        return 0 if success else 1


if __name__ == "__main__":
    raise SystemExit(main())
