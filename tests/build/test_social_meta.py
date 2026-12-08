"""The social preview and the touch icon are published with the pages.

Builds the site with the development build and reads the home page and the
copied assets. The test fails when the head loses the image tags or when the
PNG files are missing or have the wrong size.

Run from the repository root, with the interpreter of `.venv/`:

    .venv/bin/python -m unittest discover -s tests/build -t tests/build -p "test_social_meta.py"
"""

import struct
import subprocess
import sys
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DIST = REPO / "dist"
LOGO = DIST / "assets" / "logo"


def png_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()
    return struct.unpack(">II", data[16:24])


class SocialMetaTest(unittest.TestCase):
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
        cls.home = (DIST / "index.html").read_text(encoding="utf-8")

    def test_open_graph_image_is_the_square_avatar(self):
        self.assertIn(
            '<meta property="og:image" content="http://localhost/assets/logo/og-image.png">',
            self.home,
        )
        self.assertIn('<meta property="og:image:width" content="1024">', self.home)
        self.assertIn('<meta property="og:image:height" content="1024">', self.home)
        self.assertIn('<meta property="og:image:type" content="image/png">', self.home)
        self.assertIn(
            '<meta property="og:image:alt" content="Autonomia Tecnológica">',
            self.home,
        )
        self.assertIn(
            '<meta name="twitter:image" content="http://localhost/assets/logo/og-image.png">',
            self.home,
        )

    def test_apple_touch_icon_is_linked_and_published(self):
        self.assertIn(
            '<link rel="apple-touch-icon" href="/assets/logo/apple-touch-icon.png" sizes="180x180">',
            self.home,
        )
        self.assertEqual(png_size(LOGO / "apple-touch-icon.png"), (180, 180))

    def test_open_graph_image_is_published(self):
        self.assertEqual(png_size(LOGO / "og-image.png"), (1024, 1024))


if __name__ == "__main__":
    unittest.main()
