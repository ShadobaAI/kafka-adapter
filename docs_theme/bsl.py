"""Highlight the Russian BSL used in examples with the site's Pygments theme."""

import re

from pygments.lexer import RegexLexer, words
from pygments.token import Comment, Keyword, Name, Number, String, Text
from pymdownx.highlight import Highlight, HighlightExtension


class BslLexer(RegexLexer):
    name = "1С"
    aliases = ["bsl"]
    flags = re.IGNORECASE | re.MULTILINE
    tokens = {
        "root": [
            (r"//[^\n]*", Comment.Single),
            (r"^[ \t]*[&#].*", Comment.Preproc),
            (r'"(?:""|[^"])*"', String),
            (r"'[^']*'", String.Date),
            (r"\b\d+(?:\.\d+)?\b", Number),
            (words(("Истина", "Ложь", "Неопределено", "Null"), suffix=r"\b"), Keyword.Constant),
            (words((
                "Функция", "КонецФункции", "Процедура", "КонецПроцедуры", "Экспорт",
                "Если", "Тогда", "ИначеЕсли", "Иначе", "КонецЕсли", "Возврат", "Новый",
                "Цикл", "КонецЦикла", "Для", "Каждого", "Из", "По", "Пока", "Прервать",
                "Продолжить", "Попытка", "Исключение", "ВызватьИсключение", "КонецПопытки",
                "Знач", "Перем", "Не", "И", "Или", "Асинх", "Ждать",
            ), suffix=r"\b"), Keyword),
            (r"\w+(?=\s*\()", Name.Function),
            (r"\w+|\s+|.", Text),
        ],
    }


class PortalHighlight(Highlight):
    def get_lexer(self, src, language, inline, stripnl):
        if language == "bsl":
            return BslLexer(stripnl=stripnl), language
        return super().get_lexer(src, language, inline, stripnl)


class PortalExtension(HighlightExtension):
    def get_pymdownx_highlighter(self):
        return PortalHighlight


def on_config(config):
    name = "pymdownx.highlight"
    if name in config.markdown_extensions:
        index = config.markdown_extensions.index(name)
        config.markdown_extensions[index] = PortalExtension(**config.mdx_configs[name])
    return config
