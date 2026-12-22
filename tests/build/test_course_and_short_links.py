"""The course is built under the locale, and addresses without language lead to pt-br.

Run from the repository root:

    python3 -m unittest discover -s tests/build -t tests/build -p "test_course_and_short_links.py"
"""

import json
import subprocess
import sys
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DIST = REPO / "dist"


class CourseAndShortLinksTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        result = subprocess.run([sys.executable, "-m", "src.build"], cwd=REPO, capture_output=True, text=True)
        if result.returncode != 0:
            raise RuntimeError(f"development build failed:\n{result.stderr}")

    def test_course_page_and_text_are_built(self):
        page = (DIST / "pt-br" / "curso" / "index.html").read_text(encoding="utf-8")
        self.assertIn('<html lang="pt-BR">', page)
        self.assertNotIn("{{", page)
        strings = json.loads((DIST / "pt-br" / "curso" / "i18n" / "pt-BR.json").read_text(encoding="utf-8"))
        self.assertIn("meta", strings)

    def test_every_offline_file_of_the_course_exists(self):
        worker = (DIST / "pt-br" / "curso" / "sw.js").read_text(encoding="utf-8")
        listed = worker.split("const FILES = [")[1].split("];")[0]
        for name in [part.strip().strip("'") for part in listed.split(",") if part.strip()]:
            if name != "./":
                self.assertTrue((DIST / "pt-br" / "curso" / name).is_file(), name)

    def test_short_addresses_lead_to_the_default_language(self):
        for short in ("manifesto", "curso", "artigos", "grafo"):
            page = (DIST / short / "index.html").read_text(encoding="utf-8")
            self.assertIn(f'location.replace("/pt-br/{short}/"', page)

    def test_short_addresses_stay_out_of_the_sitemap(self):
        sitemap = (DIST / "sitemap.xml").read_text(encoding="utf-8")
        self.assertNotIn("<loc>http://localhost/manifesto/</loc>", sitemap)
        self.assertIn("<loc>http://localhost/pt-br/curso/</loc>", sitemap)


if __name__ == "__main__":
    unittest.main()
