"""The open course: a static 3D app copied under each locale that has course text.

Its code is in src/course/ and its text in i18n/course/<locale>.json. The build writes
<locale>/<segment>/ with the page, the scripts and the text of that language.
"""

import html
import json
from pathlib import Path

from .content import BuildError

COURSE_DIR = "src/course"
TEXT_DIR = "i18n/course"
PAGE = "index.html"
# Served as they are; the rest of the folder is documentation.
ASSET_PATTERNS = ("sw.js", "favicon.svg", "css/*.css", "js/**/*.js", "vendor/**/*")


def course_locales(root: Path, locales: list[str]) -> list[str]:
    return [locale for locale in locales if (root / TEXT_DIR / f"{locale}.json").is_file()]


def course_page(root: Path, locale: str, lang: str, canonical: str, site_name: str) -> tuple[str, str]:
    """The page of the course in a language, and its title and description ready for HTML."""
    where = f"{TEXT_DIR}/{locale}.json"
    try:
        meta = json.loads((root / where).read_text(encoding="utf-8"))["meta"]
        values = {"lang": lang, "title": meta["title"], "description": meta["description"],
                  "canonical": canonical, "site": site_name}
    except (OSError, json.JSONDecodeError, KeyError) as exc:
        raise BuildError(f"{where}: cannot read meta.title and meta.description ({exc})") from exc
    page = (root / COURSE_DIR / PAGE).read_text(encoding="utf-8")
    for key, value in values.items():
        page = page.replace("{{%s}}" % key, html.escape(value))
    return page, values["title"]


def course_files(root: Path, locale: str, lang: str, base: str) -> dict[str, Path]:
    """Output path -> source file, for everything the page loads. base is like pt-br/curso."""
    source = root / COURSE_DIR
    files = {
        f"{base}/{path.relative_to(source).as_posix()}": path
        for pattern in ASSET_PATTERNS
        for path in sorted(source.glob(pattern))
        if path.is_file()
    }
    files[f"{base}/i18n/{lang}.json"] = root / TEXT_DIR / f"{locale}.json"
    return files
