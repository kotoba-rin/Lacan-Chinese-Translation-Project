"""Build the theme from the pinned submodule or verify its published browser assets."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import runpy
import subprocess


HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
MODULE = HERE / "kotoba-rin-front"
THEME = ROOT / "theme"
MANIFEST = HERE / "manifest.json"


def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()


def gitlink():
    if not (ROOT / ".git").exists():
        return None  # A source archive has no index. Require explicit prebuilt mode.
    path = MODULE.relative_to(ROOT).as_posix()
    entry = git(ROOT, "ls-files", "--stage", "--", path).split()
    if len(entry) != 4 or entry[0] != "160000" or entry[2:] != ["0", path]:
        raise SystemExit(f"Missing or conflicted gitlink: {path}")
    return entry[1]


def fingerprint(revision, assets):
    inputs = [HERE / "project.json"]
    for folder in ("ebook", "nav", "reader", "toggle"):
        inputs.extend(p for p in (HERE / folder).iterdir() if p.suffix in (".css", ".js", ".hbs"))
    return {
        "gitlink": revision,
        "inputs": {p.relative_to(HERE).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                   for p in sorted(inputs)},
        "theme": {name: hashlib.sha256(data).hexdigest() for name, data in sorted(assets.items())},
    }


def verify_prebuilt(revision):
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    # The internal GitLab is not available to public runners. Never fetch a moving branch.
    assets = {p.name: p.read_bytes() for p in THEME.iterdir()
              if p.name != "lacan-analytics.js" and p.suffix in (".hbs", ".js", ".css")}
    if fingerprint(revision or manifest["gitlink"], assets) != manifest:
        raise SystemExit("Stale prebuilt theme. Initialize the submodule and run python3 frontend/build.py")
    print("Verified prebuilt mdBook theme for", manifest["gitlink"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="check generated files without writing")
    parser.add_argument("--prebuilt", action="store_true", help="verify the checked-in assets only")
    args = parser.parse_args()
    revision = gitlink()
    installed = (MODULE / ".git").exists()
    if args.prebuilt or (not installed and (os.environ.get("JENKINS_URL") or
                                            os.environ.get("KOTOBA_FRONTEND_PREBUILT") == "1")):
        verify_prebuilt(revision)
        return

    if not revision or not installed or git(MODULE, "rev-parse", "HEAD") != revision:
        raise SystemExit("Run git submodule update --init --checkout -- frontend/kotoba-rin-front")
    if git(MODULE, "status", "--porcelain", "--untracked-files=no"):
        raise SystemExit("The kotoba-rin-front checkout has uncommitted changes")

    # Use the module's renderer directly, with this book's adapters and no discovery or ZIP.
    shared = runpy.run_path(str(MODULE / "build.py"))
    assets = shared["render"](HERE, shared["templates"](HERE, MODULE))
    manifest = fingerprint(revision, assets)
    files = {THEME / name: data for name, data in assets.items()}
    files[MANIFEST] = (json.dumps(manifest, indent=2) + "\n").encode()
    changed = [p for p, data in files.items() if not p.is_file() or p.read_bytes() != data]
    if args.check and changed:
        raise SystemExit("Out of date: " + ", ".join(str(p.relative_to(ROOT)) for p in changed))
    print("mdBook theme from frontend/kotoba-rin-front at", revision)
    for path in changed:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(files[path])


if __name__ == "__main__":
    main()
