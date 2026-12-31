"""Exercise the pinned reader in disposable checkouts, without fetching dependencies."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
if ROOT.name == ".github":
    ROOT = ROOT.parent
MODULE = "frontend/kotoba-rin-front"


class FrontendTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        # Never inherit a CI job's real worktree or index in the disposable repo.
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        self.env.update(GIT_ALLOW_PROTOCOL="file", GIT_TERMINAL_PROMPT="0")
        for key in ("JENKINS_URL", "KOTOBA_FRONTEND_PREBUILT", "KOTOBA_RIN_FRONT"):
            self.env.pop(key, None)
        shutil.copytree(ROOT / "frontend", self.root / "frontend",
                        ignore=shutil.ignore_patterns("kotoba-rin-front", "manifest.json", "__pycache__"))
        shutil.copyfile(ROOT / ".gitmodules", self.root / ".gitmodules")
        self.theme = self.root / "theme"
        self.theme.mkdir()
        config = json.loads((ROOT / "frontend/project.json").read_text(encoding="utf-8"))
        self.overrides = set(config.get("overrides", []))
        for name in self.overrides:
            shutil.copyfile(ROOT / "theme" / name, self.theme / name)

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root, env=self.env, text=True).strip()

    def pin(self, revision):
        # Only the parent gitlink is needed. No parent commits or remotes.
        self.git("init", "--quiet")
        self.git("update-index", "--add", "--cacheinfo", "160000", revision, MODULE)

    def checkout(self, mismatch=False):
        source = ROOT / MODULE
        if not (source / ".git").exists():
            self.skipTest("Requires an initialized frontend submodule")
        self.git("clone", "--quiet", "--local", "--no-hardlinks", "--no-recurse-submodules",
                 str(source), MODULE)
        revision = self.git("-C", MODULE, "rev-parse", "HEAD")
        self.pin("1" * len(revision) if mismatch else revision)

    def assemble(self, *args, error=None, **env):
        result = subprocess.run([sys.executable, "-B", "frontend/build.py", *args],
                                cwd=self.root, env={**self.env, **env}, text=True, capture_output=True)
        if error is None:
            self.assertEqual(result.returncode, 0, result.stderr)
        else:
            self.assertNotEqual(result.returncode, 0, result.stdout)
            self.assertIn(error, result.stderr)

    def test_frontend_is_a_sibling_on_the_parent_remote(self):
        url = self.git("config", "--file", ".gitmodules", "--get", "submodule.kotoba-rin-front.url")
        self.assertEqual(url, "../kotoba-rin-front.git")

    def expect_missing_module(self):
        # Leftovers from a previous build must never enable an implicit fallback.
        head = self.theme / "head.hbs"
        head.write_bytes(b"old theme")
        (self.root / "frontend/manifest.json").write_bytes(b"{}")
        for env in ({}, {"JENKINS_URL": "local"}, {"KOTOBA_FRONTEND_PREBUILT": "1"}):
            for args in ((), ("--check",)):
                with self.subTest(env=env, args=args):
                    self.assemble(*args, error="git submodule update", **env)
                    self.assertEqual(head.read_bytes(), b"old theme")

    def test_uninitialized_gitlink_refuses_cached_assets(self):
        self.pin("1" * 40)
        (self.root / MODULE).mkdir()
        self.expect_missing_module()

    def test_archive_without_git_metadata_refuses_cached_assets(self):
        self.expect_missing_module()

    def test_wrong_revision_is_rejected(self):
        self.checkout(mismatch=True)
        for args in ((), ("--check",)):
            self.assemble(*args, error="git submodule update")
        self.assertFalse((self.theme / "head.hbs").exists())

    def test_uncommitted_submodule_changes_are_rejected(self):
        self.checkout()
        (self.root / MODULE / "src/head.hbs").write_bytes(b"dirty")
        for args in ((), ("--check",)):
            self.assemble(*args, error="uncommitted changes")
        self.assertFalse((self.theme / "head.hbs").exists())

    def test_build_from_scratch_and_check_without_writing(self):
        self.checkout()
        head = self.theme / "head.hbs"
        self.assemble("--check", error="head.hbs")
        self.assertFalse(head.exists())
        self.assemble()
        self.assemble("--check")
        self.assertFalse((self.root / "frontend/manifest.json").exists())
        expected = set(re.findall(r'"theme/([^"]+)"', (ROOT / "book.toml").read_text(encoding="utf-8")))
        expected.discard("lacan-analytics.js")
        self.assertEqual({p.name for p in self.theme.iterdir()}, expected | self.overrides | {"head.hbs"})
        original = head.read_bytes()
        head.write_bytes(b"drift")
        self.assemble("--check", error="head.hbs")
        self.assertEqual(head.read_bytes(), b"drift")
        self.assemble()
        self.assertEqual(head.read_bytes(), original)
