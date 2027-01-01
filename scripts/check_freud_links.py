"""Check seminar references against the two Obsidian vaults and both mdBooks."""

import argparse
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from build_from_texts import (
    FREUD_ID, FREUD_LINK_RE, FREUD_WORKS, ID_RE, ROOT, freud_reader_href, split_translation_chunks,
    validate_freud_references,
)


def paragraph_preview(block: str) -> str:
    """Only quote seminar prose, never translator notes, personal notes or references."""
    block = FREUD_LINK_RE.sub("", block)
    prose = next((" ".join(lines) for kind, lines in split_translation_chunks(block)
                  if kind == "normal" and re.sub(r"<!--.*?-->", "", " ".join(lines)).strip()), "")
    prose = re.sub(r"<!--.*?-->|<[^>]*>|\[注\d*\]|!\[\[.*?\]\]", "", prose)
    prose = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", prose)
    prose = " ".join(prose.replace("*", "").split()).lstrip("#- ")
    if not prose or re.search(r"\[\[|://|\$|\{\{|\\\(", prose[:120]):
        return ""
    return prose if len(prose) <= 120 else prose[:120].rstrip() + "…"


def backlink(path: Path, anchor: str, description: str) -> dict:
    match = re.fullmatch(r"s(\d+[a-z]?)-(\d{2})-(\d{4})", anchor)
    if not match or not path.parents[1].name.startswith(f"s{match[1]}-") or not path.stem.endswith("-" + match[2]):
        raise ValueError(f"Unexpected seminar location: {path}#{anchor}")
    volume, lesson, paragraph = match.groups()
    return {
        "id": anchor,
        "path": unicodedata.normalize("NFC", path.relative_to(ROOT).as_posix()),
        "label": f"第{volume}卷 · 第{int(lesson)}课 · {paragraph}",
        "topic": description.partition("》· ")[2] or description,
    }


def freud_catalog(freud: Path) -> tuple[dict[str, str], set[str]]:
    """Each work has one stable prefix. The hidden IDs include quoted note continuations."""
    works = {}
    segments = set()
    for folder in ("texts", "supplement"):
        # Match freud_corpus.LOCATIONS, including in vaults with local seminar drafts.
        for path in sorted((freud / folder).glob("*_GW-*/translation/*.md")):
            source = path.read_text(encoding="utf-8")
            ids = re.findall(r"(?m)^(?:> )?<!-- id: ([\w-]+) -->$", source)
            if not ids or any(not FREUD_ID.fullmatch(pid) for pid in ids):
                raise ValueError(f"Missing or malformed Freud paragraph IDs in {path}")
            key = ids[0].rsplit("-", 1)[0]
            if key in works or any(pid.rsplit("-", 1)[0] != key for pid in ids) or len(set(ids)) != len(ids):
                raise ValueError(f"Ambiguous work or duplicate paragraph IDs in {path}")
            if re.search(r'(?:<a id="|\^)freud-(?:[0-9]{2}|nb)-[0-9]{2}-[0-9]{4}\b', source):
                raise ValueError(f"Obsolete paragraph marker in {path}")
            works[key] = unicodedata.normalize("NFC", path.relative_to(freud).as_posix())
            freud_reader_href(ids[0], works)
            segments.update(ids)
    return dict(sorted(works.items())), segments


def sync_index(path: Path, content: dict, write: bool) -> None:
    if path.exists() and json.loads(path.read_text(encoding="utf-8")) == content:
        return
    if not write:
        raise ValueError(f"Stale or missing {path}. Refresh with --sources-only --write-backlinks")
    path.parent.mkdir(exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(content, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def check(freud: Path, freud_book: Path, sources_only: bool, write_backlinks: bool = False) -> None:
    works, segments = freud_catalog(freud)
    targets = defaultdict(set)
    backlinks = defaultdict(list)
    paragraphs = lessons = links = total = 0
    for path in sorted((ROOT / "texts").glob("s[0-9]*/translation/*.md")):
        total += 1
        source = path.read_text(encoding="utf-8")
        validate_freud_references(source, path)
        expected = []
        chunks = ID_RE.split(source)
        for anchor, block in zip(chunks[1::2], chunks[2::2]):
            refs = FREUD_LINK_RE.findall(block)
            if refs:
                paragraphs += 1
                preview = paragraph_preview(block)
            for description, paragraph in refs:
                if paragraph not in segments:
                    raise ValueError(f"Unknown Freud paragraph {paragraph} at {path}#{anchor}")
                href = freud_reader_href(paragraph, works)
                target = works[paragraph.rsplit("-", 1)[0]]
                targets[Path(target)].add(paragraph)
                item = backlink(path, anchor, description)
                if preview:
                    item["preview"] = preview
                backlinks[paragraph].append(item)
                expected.append((anchor, href))
        if len(expected) != source.count("> 参读弗洛伊德　"):
            raise ValueError(f"Malformed Freud reference in {path}")
        lessons += bool(expected)
        links += len(expected)
        if sources_only:
            continue
        page = ROOT / "book" / path.parents[1].name / path.with_suffix(".html").name
        html = page.read_text(encoding="utf-8")
        parts = re.split(r'<section id="([^"]+)" class="parallel-paragraph"', html)
        actual = [(anchor, href) for anchor, section in zip(parts[1::2], parts[2::2])
                  for href in re.findall(r'<a href="(/freud-gw/[^"]+)"', section)]
        if actual != expected or "vault=Freud-Chinese-Translation-Project" in html:
            raise ValueError(f"Unexpected links or paragraph placement in {page}")

    if not links:
        raise ValueError("No Freud references found")
    if not sources_only:
        for path, ids in targets.items():
            html = (freud_book / path.with_suffix(".html")).read_text(encoding="utf-8")
            rendered = Counter(re.findall(r'\sid="(freud-[\w-]+)"', html))
            missing = {pid for pid in ids if rendered[pid] != 1}
            if missing or "^freud-" in html:
                raise ValueError(f"Invalid HTML anchors or exposed block IDs in {path}: {sorted(missing)}")
    index = freud / "references" / "lacan.json"
    for items in backlinks.values():
        items.sort(key=lambda ref: (int(re.match(r"s(\d+)", ref["id"])[1]), ref["id"]))
    content = {"version": 1, "backlinks": dict(sorted(backlinks.items()))}
    sync_index(FREUD_WORKS, works, write_backlinks)
    sync_index(index, content, write_backlinks)
    print(f"Checked {total} lessons. {links} links in {paragraphs} blocks of {lessons} lessons, "
          f"{sum(map(len, targets.values()))} targets in {len(targets)} Freud texts.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--freud-root", type=Path, default=ROOT.parent / "Freud-Chinese-Translation-Project")
    parser.add_argument("--freud-book", type=Path, help="Override the Freud reader output directory")
    parser.add_argument("--sources-only", action="store_true", help="Skip the HTML checks")
    parser.add_argument("--write-backlinks", action="store_true", help="Regenerate the work paths and the Freud vault backlink index")
    args = parser.parse_args()
    check(args.freud_root, args.freud_book or args.freud_root / "book", args.sources_only, args.write_backlinks)
