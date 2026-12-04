"""MANIFESTO.md at the site root: the manifesto points from i18n, in order, listed in llms.txt.

Run from the repository root:

    python3 -m unittest discover -s tests/build -t tests/build -p "test_manifesto_file.py"
"""

import json
import subprocess
import sys
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DIST = REPO / "dist"


class ManifestoFileTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        result = subprocess.run([sys.executable, "-m", "src.build"], cwd=REPO, capture_output=True, text=True)
        if result.returncode != 0:
            raise RuntimeError(f"development build failed:\n{result.stderr}")
        cls.text = (DIST / "MANIFESTO.md").read_text(encoding="utf-8")
        cls.points = json.loads((REPO / "i18n" / "pt_BR.json").read_text(encoding="utf-8"))["pages"]["manifesto"]["points"]

    def test_every_point_is_there_in_order(self):
        lines = [line for line in self.text.splitlines() if line]
        self.assertEqual(lines[0], "# Manifesto")
        self.assertEqual(lines[1:], [f"{n}) {p}" for n, p in enumerate(self.points, 1)])

    def test_llms_txt_lists_it(self):
        self.assertIn("/MANIFESTO.md)", (DIST / "llms.txt").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
