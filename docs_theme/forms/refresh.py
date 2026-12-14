"""Обновление общего браузерного модуля «Накидки». В обычной сборке не участвует."""

from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import os
import sys

REVISION = "9fbbe3be4cd6238dbbdba89e233dddae1e6970a2"
SOURCE = f"https://github.com/ShadobaAI/md_morph_ai/tree/{REVISION}"
OUTPUT = Path(__file__).resolve().parents[2] / "docs" / "assets" / "forms" / "vendor"
BUILD = """
const {build} = require("esbuild")
build({
  stdin: {
    contents: 'export {parseForm} from "./parser"; export {renderPreview} from "./preview"',
    resolveDir: process.cwd(), loader: "ts",
  },
  alias: {"@": require("node:path").resolve("vendor/md_design/lib")},
  bundle: true, minify: true, format: "iife", globalName: "Nakidka",
  platform: "browser", target: "es2022", legalComments: "inline",
  banner: {js: "/*! Накидка · MPL-2.0 · see NOTICE.txt for sources and licenses */"},
  outfile: "dist/nakidka.min.js",
}).catch(() => process.exit(1))
"""


def refresh(checkout):
    npm = "npm.cmd" if os.name == "nt" else "npm"
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        archive = root / "source.zip"
        run(["git", "-C", checkout, "archive", "-o", archive, REVISION], check=True)
        with ZipFile(archive) as source:
            source.extractall(root)
        for command in ([npm, "ci", "--ignore-scripts", "--no-audit", "--no-fund"],
                        [npm, "run", "build"], ["node", "-e", BUILD]):
            run(command, cwd=root, check=True)
        OUTPUT.mkdir(parents=True, exist_ok=True)
        for name in ("nakidka.min.js", "preview.css"):
            (OUTPUT / name).write_bytes((root / "dist" / name).read_bytes())
        notices = [f"Накидка (MPL-2.0). Unmodified source: {SOURCE}\n"
                   "Browser entries: parser.ts, preview.ts, preview.css.\n"
                   "Bundling script: docs_theme/forms/refresh.py in ShadobaAI/kafka-adapter.\n"
                   "The upstream distribution includes additional export dependencies.\n"]
        for name in ("LICENSE", "vendor/md_design/LICENSE.md", "vendor/UPSTREAM.json", "dist/THIRD_PARTY.md"):
            notices.append((root / name).read_text(encoding="utf-8"))
        (OUTPUT / "NOTICE.txt").write_text("\n".join(notices), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    refresh(sys.argv[1])
