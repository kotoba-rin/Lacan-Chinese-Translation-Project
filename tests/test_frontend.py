"""Check the pinned reader, including builds without an initialized submodule."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
if ROOT.name == ".github":
    ROOT = ROOT.parent


class FrontendTest(unittest.TestCase):
    def assemble(self, root, *args):
        env = os.environ.copy()
        for key in ("JENKINS_URL", "KOTOBA_FRONTEND_PREBUILT"):
            env.pop(key, None)
        return subprocess.run([sys.executable, "frontend/build.py", *args], cwd=root, env=env,
                              text=True, capture_output=True)

    def test_frontend_is_a_sibling_on_the_parent_remote(self):
        url = subprocess.check_output(
            ["git", "config", "--file", ".gitmodules", "--get", "submodule.kotoba-rin-front.url"],
            cwd=ROOT, text=True,
        ).strip()
        self.assertEqual(url, "../kotoba-rin-front.git")

    def test_checked_in_assets_match_pin(self):
        result = self.assemble(ROOT, "--prebuilt")
        self.assertEqual(result.returncode, 0, result.stderr)
        if (ROOT / "frontend/kotoba-rin-front/.git").exists():
            result = self.assemble(ROOT, "--check")
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_source_archive_requires_opt_in_and_rejects_stale_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            shutil.copytree(ROOT / "frontend", root / "frontend",
                            ignore=shutil.ignore_patterns("kotoba-rin-front"))
            shutil.copytree(ROOT / "theme", root / "theme", ignore=shutil.ignore_patterns("vendor"))
            result = self.assemble(root)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("git submodule update", result.stderr)
            result = self.assemble(root, "--prebuilt")
            self.assertEqual(result.returncode, 0, result.stderr)
            for path in ("frontend/reader/edition.js", "theme/head.hbs"):
                with self.subTest(path=path):
                    (root / path).write_bytes(b"stale")
                    self.assertNotEqual(self.assemble(root, "--prebuilt").returncode, 0)
                    self.assertEqual((root / path).read_bytes(), b"stale")
                    shutil.copyfile(ROOT / path, root / path)
