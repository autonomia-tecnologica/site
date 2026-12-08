"""The Projects page links the published Redemoinho repository.

Builds the site with the development build and reads the Projects page. The
test fails when the card has no link, when the old "coming soon" text returns,
or when the name and image are dropped.

Run from the repository root, with the interpreter of `.venv/`:

    .venv/bin/python -m unittest discover -s tests/build -t tests/build -p "test_projects.py"
"""

import subprocess
import sys
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DIST = REPO / "dist"
PAGE = DIST / "pt-br" / "projetos" / "index.html"
REPOSITORY = "https://github.com/autonomia-tecnologica/redemoinho"


class ProjectsPageTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        result = subprocess.run(
            [sys.executable, "-m", "src.build"],
            cwd=REPO,
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            raise RuntimeError(f"development build failed:\n{result.stderr}")
        cls.page = PAGE.read_text(encoding="utf-8")

    def test_redemoinho_card_links_the_public_repository(self):
        self.assertIn(f'href="{REPOSITORY}" rel="noopener" target="_blank"', self.page)

    def test_page_no_longer_says_the_repository_is_coming(self):
        self.assertNotIn("sai em breve", self.page)
        self.assertNotIn("quando ele for aberto", self.page)

    def test_card_keeps_the_name_and_the_image(self):
        self.assertIn("<h2>Redemoinho", self.page)
        self.assertIn('src="/assets/projects/redemoinho.png"', self.page)


if __name__ == "__main__":
    unittest.main()
