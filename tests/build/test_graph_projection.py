"""The isometric projection of the map (src/scripts/graph-projection.js), run in Node.

Rafael asked for the horizontal mirror of the earlier view (item 587): world +x to the lower right,
+y to the lower left, +z up. "Girar" turns the picture counter-clockwise on screen, seen from above;
four quarter turns come back to the start, and unproject inverts project. The layout's Python copy of
the projection (src/build/graph_space.py) must give the same screen points.

Run from the repository root (skipped when `node` is not installed):

    .venv/bin/python -m unittest discover -s tests/build -t tests/build -p "test_graph_projection.py"
"""

import json
import math
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from src.build.graph_space import project as python_project  # noqa: E402

MODULE = (REPO / "src" / "scripts" / "graph-projection.js").as_uri()
NODE = shutil.which("node")
SAMPLES = [(1.5, -2.0, 0.7), (-3.25, 0.5, 2.0), (0.0, 4.0, -1.5)]

SCRIPT = """
import { QUARTER, project, unproject } from %s;
const out = {};
out.origin = project(0, 0, 0, 0);
out.x = project(1, 0, 0, 0);
out.y = project(0, 1, 0, 0);
out.z = project(0, 0, 1, 0);
out.near = project(1, 1, 0, 0);
out.up = project(0, 0, 1, 0);
const point = [3.5, -2];
const turns = [];
for (let k = 1; k <= 4; k++) { turns.push(project(point[0], point[1], 0.7, k * QUARTER)); }
out.turns = turns;
out.start = project(point[0], point[1], 0.7, 0);
out.quarter = project(1, 0, 0, QUARTER);
out.minusY = project(0, -1, 0, 0);
const p = project(2.25, -4.5, 1.25, 1.3);
out.back = unproject(p[0], p[1], 1.3, 1.25);
out.samples = %s.map(([x, y, z]) => [0, 1, 2, 3].map((k) => project(x, y, z, k * QUARTER).slice(0, 2)));
console.log(JSON.stringify(out));
"""


@unittest.skipUnless(NODE, "node is not installed")
class ProjectionTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(
            [NODE, "--input-type=module", "-e", SCRIPT % (json.dumps(MODULE), json.dumps(SAMPLES))],
            capture_output=True, text=True, check=True,
        )
        cls.out = json.loads(run.stdout)

    def assertPoint(self, actual, expected):
        for a, b in zip(actual, expected):
            self.assertAlmostEqual(a, b, places=6)

    def test_known_screen_positions_of_the_axes(self):
        c30 = math.cos(math.pi / 6)
        self.assertPoint(self.out["origin"][:2], (0, 0))
        self.assertPoint(self.out["x"][:2], (c30, 0.5))  # lower right
        self.assertPoint(self.out["y"][:2], (-c30, 0.5))  # lower left
        self.assertPoint(self.out["z"][:2], (0, -1))  # straight up (screen y grows downwards)

    def test_mirror_of_the_right_handed_view(self):
        # With y up, going from the image of +x to the image of +y turns clockwise: the horizontal
        # mirror of the right-handed view of item 585, which Rafael read as running the wrong way.
        xx, xy = self.out["x"][0], -self.out["x"][1]
        yx, yy = self.out["y"][0], -self.out["y"][1]
        self.assertLess(xx * yy - xy * yx, 0)

    def test_depth_grows_toward_the_camera(self):
        self.assertGreater(self.out["near"][2], self.out["origin"][2])
        self.assertGreater(self.out["up"][2], self.out["origin"][2])

    def test_a_quarter_turn_is_counter_clockwise_on_screen(self):
        # The image of +x moves from the lower right to the upper right, where -y was.
        self.assertPoint(self.out["quarter"][:2], self.out["minusY"][:2])
        self.assertLess(self.out["quarter"][1], self.out["x"][1])

    def test_four_quarter_turns_come_back_to_the_start(self):
        self.assertPoint(self.out["turns"][3], self.out["start"])
        self.assertNotAlmostEqual(self.out["turns"][0][0], self.out["start"][0])

    def test_unproject_inverts_project_at_a_known_height(self):
        self.assertPoint(self.out["back"], (2.25, -4.5))

    def test_the_layout_measures_the_same_screen(self):
        for sample, views in zip(SAMPLES, self.out["samples"]):
            for quarter, expected in enumerate(views):
                self.assertPoint(python_project(sample, quarter), expected)


if __name__ == "__main__":
    unittest.main()
