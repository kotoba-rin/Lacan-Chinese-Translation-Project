"""Generate the mdBook theme from this checkout's pinned frontend submodule."""

import argparse
import json
from pathlib import Path
import runpy
import subprocess
import sys


HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
MODULE = HERE / "kotoba-rin-front"
THEME = ROOT / "theme"
SUBMODULE = MODULE.relative_to(ROOT).as_posix()
INIT = (f"Run git submodule sync -- {SUBMODULE} and "
        f"git submodule update --init --checkout -- {SUBMODULE}")


def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()


def pinned_revision():
    if not (ROOT / ".git").exists():
        raise SystemExit(f"A Git checkout with its submodule is required. {INIT}")
    entry = git(ROOT, "ls-files", "--stage", "--", SUBMODULE).split()
    if len(entry) != 4 or entry[0] != "160000" or entry[2:] != ["0", SUBMODULE]:
        raise SystemExit(f"Missing or conflicted gitlink: {SUBMODULE}. {INIT}")
    if not (MODULE / ".git").exists() or git(MODULE, "rev-parse", "HEAD") != entry[1]:
        raise SystemExit(INIT)
    if git(MODULE, "status", "--porcelain", "--untracked-files=no"):
        raise SystemExit("The kotoba-rin-front checkout has uncommitted changes")
    return entry[1]


def assemble(check=False):
    revision = pinned_revision()
    shared = runpy.run_path(str(MODULE / "build.py"))
    assets = shared["render"](HERE, shared["templates"](HERE, MODULE))
    changed = [THEME / name for name, data in assets.items()
               if not (THEME / name).is_file() or (THEME / name).read_bytes() != data]
    if check and changed:
        raise SystemExit("Out of date: " + ", ".join(str(p.relative_to(ROOT)) for p in changed))
    for path in changed:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(assets[path.name])
    print(f"mdBook theme from {SUBMODULE} at {revision}", file=sys.stderr)


def main():
    # mdBook probes support before passing [context, book] on stdin.
    if sys.argv[1:3] == ["--mdbook", "supports"]:
        return
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="compare generated files without writing")
    mode.add_argument("--mdbook", action="store_true", help="run as an mdBook preprocessor")
    args = parser.parse_args()
    if args.mdbook:
        _, book = json.load(sys.stdin.buffer)
        assemble()
        json.dump(book, sys.stdout, ensure_ascii=False)
    else:
        assemble(args.check)


if __name__ == "__main__":
    main()
