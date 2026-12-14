"""Готовит автономные страницы форм из MD, отдельно от Markdown статей."""

from html import escape
from pathlib import Path
import re

from mkdocs.exceptions import PluginError
from mkdocs.structure.files import File
from mkdocs.utils import get_relative_url

SOURCES = Path(__file__).parent / "forms"
BASE = "assets/forms"
TITLES = {
    "broker": "Брокер", "producer": "Продюсер", "consumer": "Консьюмер",
    "queue": "Исходящие сообщения", "registration": "Регистрация изменений",
    "batch": "Пакетная регистрация", "admin": "Администрирование",
    "menu": "Меню Kafka", "dispatcher": "Диспетчер задач", "filter": "Отбор регистрации",
    "history": "История выгрузки", "incoming": "Входящие сообщения",
}
REFERENCES = {
    "queue": ("", "-delete"), "broker": ("", "-params"),
    "registration": ("", "-catalog", "-document", "-information", "-dependent", "-accumulation"),
    "batch": ("", "-selected"),
    "admin": ("", "-off", "-jobs", "-scheduled", "-queues", "-logging"),
    "menu": ("",), "dispatcher": ("",), "filter": ("",), "incoming": ("",),
    "history": ("", "-result"),
}
# Разные точки входа в одно окно. Вариант не требует копии формы.
STATES = {
    "admin": ("off", "jobs", "scheduled", "queues", "logging"),
    "dispatcher": ("producer", "consumer", "start"),
    "queue": ("delete",),
}
SCRIPTS = {
    "registration": ".registration,.batch",
    "admin": ".admin,.menu,.dispatcher,.filter",
    "messages": ".queue,.incoming,.history",
}
HEIGHTS = {
    "admin": 644, "admin-jobs": 660, "admin-scheduled": 533, "admin-logging": 463,
    "dispatcher": 175, "menu": 230, "filter": 197, "history": 375, "queue-delete": 365,
    "registration": 480, "batch": 480, "broker": 480,
}
TAG = re.compile(r"<!-- demo:([a-z-]+) -->")


def runtime(files, config):
    """Библиотека и обработчики всегда загружаются одной согласованной версией."""
    def script(name):
        resource = files.get_file_from_path(f"{BASE}/{name}.js")
        if resource is None:
            raise PluginError(f"Нет скрипта макетов {name}.js")
        files.remove(resource)
        return Path(resource.abs_src_path).read_text(encoding="utf-8-sig")

    parts = ['(() => {\n"use strict"', script("vendor/nakidka.min"), script("frame")]
    for name, selector in SCRIPTS.items():
        parts.append(f'if (document.body.matches("{selector}")) {{\n{script(name)}\n}}')
    parts.extend([script("hints"), "})();"])
    files.append(File.generated(config, f"{BASE}/runtime.js", content="\n;\n".join(parts)))


def on_files(files, config):
    runtime(files, config)
    for name in ("vendor/preview.css", "vendor/NOTICE.txt",
                 "frame.css", "host.js", "host.css", "controls.css",
                 "references/broker-edt.png", "references/consumer-edt.png",
                 "references/producer-edt.png"):
        if not files.get_file_from_path(f"{BASE}/{name}"):
            raise PluginError(f"Нет файла макетов {name}")
    for key in TITLES:
        variants = ("", "-kd") if key in {"producer", "consumer"} else ("",)
        tabs = REFERENCES.get(key, ("", "-params", "-extra"))
        for variant in variants:
            name = key + variant
            source = (SOURCES / f"{name}.md").read_text(encoding="utf-8-sig")
            for tab in tabs:
                ref = f"{BASE}/references/{name}{tab}.png"
                if not files.get_file_from_path(ref):
                    raise PluginError(f"Отсутствует эталон {ref}")
            content = f"""<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{TITLES[key]} · Демонстрация без подключения к 1С и Kafka</title>
<link rel="stylesheet" href="vendor/preview.css">
<link rel="stylesheet" href="frame.css">
<link rel="stylesheet" href="controls.css">
<script defer src="runtime.js"></script>
</head><body class="{key}{' kd' if variant else ''}">
<template id="source">{escape(source)}</template>
<main id="preview"></main>
</body></html>"""
            files.append(File.generated(config, f"{BASE}/{name}.html", content=content))


def on_serve(server, config, builder):
    server.watch(str(SOURCES))
    return server


def on_page_content(html, page, config, files):
    def embed(match):
        entry = match[1]
        key, _, view = entry.partition("-")
        if key not in TITLES or view and view not in STATES.get(key, ()):
            raise PluginError(f"Неизвестный макет {entry}")
        url = f"{key}.html" + (f"?view={view}" if view else "")
        ref = entry if view and f"-{view}" in REFERENCES.get(key, ()) else key
        height = HEIGHTS.get(entry, HEIGHTS.get(key, 312))
        title = TITLES[key]
        root = get_relative_url(BASE + "/", page.url)
        choices = "" if key not in {"producer", "consumer"} else f"""
        <select aria-label="Пример настройки" title="Переключить пример и восстановить его начальные данные">
          <option value="{key}">Произвольный обработчик</option>
          <option value="{key}-kd">Конвертация данных</option>
        </select>"""
        # Ссылки на прежние вкладки статических иллюстраций.
        anchors = ('<span id="proizvolnyy-obrabotchik"></span>'
                   '<span id="konvertatsiya-dannykh"></span>'
                   '<span id="dopolnitelno"></span>') if choices else ""
        if entry in {"queue", "incoming"}:
            choices = f"""
        <select aria-label="Состояние очереди" title="Сравнить учебные данные с пустой очередью">
          <option value="{key}">Пример с ошибками</option>
          <option value="queue-empty">Пустая очередь</option>
        </select>"""
        return f"""<div class="form-example" id="demo-{entry}" data-md-search-exclude>
  {anchors}
  <dialog open aria-label="Макет 1С. {title}" class="form-viewer">
    <div class="form-tools">
      {choices}
      <a title="Сравнить с исходной формой в 1С" href="{root}references/{ref}.png" target="_blank" rel="noopener">Снимок 1С</a>
      <button type="button" class="form-reset" title="Восстановить начальные значения">Сбросить</button>
      <button type="button" class="form-expand" title="Открыть форму с управлением масштабом">Увеличить</button>
    </div>
    <iframe aria-label="Демонстрация 1С. {title}" loading="lazy" sandbox="allow-scripts"
            src="{root}{url}" data-key="{key}" data-root="{root}" height="{height}"></iframe>
    <div class="form-note">
      <span>Демо без подключения к 1С и Kafka</span>
      <div class="form-zoom">
        <button type="button" aria-label="Уменьшить масштаб" title="Уменьшить масштаб">−</button>
        <output>100%</output>
        <button type="button" aria-label="Увеличить масштаб" title="Увеличить масштаб">+</button>
      </div>
    </div>
    <div class="form-tip" role="status"></div>
  </dialog>
  <noscript><style>.form-viewer[open]{{display:none!important}}</style><img src="{root}references/{ref}.png" alt="{title} в 1С"></noscript>
</div>"""

    result, count = TAG.subn(embed, html)
    if not count:
        return html
    root = get_relative_url(BASE + "/", page.url)
    return (f'<link rel="stylesheet" href="{root}host.css">\n' + result
            + f'\n<script defer src="{root}host.js"></script>')
