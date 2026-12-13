#!/usr/bin/env python3
"""Validate Lacan project knowledge-card structure and local links."""

from __future__ import annotations

import argparse
from collections import defaultdict
from dataclasses import dataclass
from datetime import date
import json
from pathlib import Path
import re
import sys
import unicodedata
from typing import Iterable

from taxonomy import (
    ALLOWED_TAG_PREFIXES,
    DEPRECATED_TAG_ALIASES,
    FIELD_TAGS,
)


REQUIRED_KEYS = ["title", "type", "verification", "tags", "verified_at"]
VERIFICATION_VALUES = {"已核实", "部分准确", "需更正", "解释性延伸"}
FORBIDDEN_CARD_TAGS = {"知识卡片", "核实", *VERIFICATION_VALUES}
TAG_RE = re.compile(r"^[\w/-]+$", re.UNICODE)
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
SEMINAR_SLUG_RE = re.compile(r"^s\d+[a-z]?(?:-|$)", re.IGNORECASE)
SEMINAR_ID = r"s\d+[a-z]?-\d{2}-\d{4}"
BOOK_ID = r"(?!s\d+[a-z]?-)[a-z][a-z0-9]*(?:-[a-z0-9]+)*-\d{4}"
SEGMENT_ID_RE = re.compile(rf"(?:{SEMINAR_ID}|{BOOK_ID})", re.IGNORECASE)
TRANSLATION_RELATION_RE = re.compile(
    r"^\[\[(?P<path>texts/[^/#|\]]+/translation/[^/#|\]]+\.md)"
    r"(?:#(?P<anchor>[^|\]]+))?\|(?P<label>[^\]]+)\]\]$"
)
KNOWLEDGE_RELATION_RE = re.compile(
    r"^\[\[(?P<path>知识库/[^#|\]]+\.md)\|(?P<label>[^\]]+)\]\]$"
)
LOCAL_LINK_RE = re.compile(
    r"\[\[(?P<path>texts/[^#|\]]+\.md)"
    r"(?:#(?P<anchor>[^|\]]+))?\|[^\]]+\]\]"
)
ID_COMMENT_RE = re.compile(r"<!--\s*ids?:\s*([^>]+?)\s*-->", re.IGNORECASE)
LANGUAGE_NOTE_RE = re.compile(r"（[^）]*(?:文|语)[^）]*）")
SEMINAR_BROWSE_RE = re.compile(
    r"^- `#(?P<tag>研讨班[^`]+)`：`texts/(?P<slug>[^/]+)/translation/`$"
)


@dataclass
class ParsedCard:
    path: Path
    metadata: dict[str, str | list[str]]
    lines: list[str]
    frontmatter_end: int


def arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "paths",
        nargs="*",
        type=Path,
        help="Optional card paths. Defaults to every knowledge card.",
    )
    parser.add_argument("--repo-root", type=Path, default=Path("."))
    parser.add_argument("--knowledge-dir", type=Path, default=Path("知识库"))
    parser.add_argument(
        "--require-card-links",
        action="store_true",
        help="Require every selected card to link at least one other knowledge card.",
    )
    parser.add_argument(
        "--audit",
        action="store_true",
        help="Audit all links and same-chapter IDs. Exit 3 when coverage is limited by missing private collections.",
    )
    args = parser.parse_args()
    if args.audit and args.paths:
        parser.error("--audit is for the entire knowledge base; omit card paths")
    return args


def unquote(value: str) -> str:
    if value.startswith('"'):
        try:
            parsed = json.loads(value)
            if isinstance(parsed, str):
                return parsed
        except ValueError:
            pass
    if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
        return value[1:-1].replace("''", "'") if value[0] == "'" else value[1:-1]
    return value


def parse_frontmatter(path: Path) -> ParsedCard:
    lines = path.read_text(encoding="utf-8").splitlines()
    if not lines or lines[0] != "---":
        raise ValueError("missing opening YAML delimiter")
    try:
        end = lines.index("---", 1)
    except ValueError as error:
        raise ValueError("missing closing YAML delimiter") from error

    metadata: dict[str, str | list[str]] = {}
    active_list: str | None = None
    for number, line in enumerate(lines[1:end], start=2):
        if line.startswith("  - "):
            if active_list is None:
                raise ValueError(f"line {number}: list item without a list key")
            items = metadata[active_list]
            if not isinstance(items, list):
                raise ValueError(f"line {number}: invalid list state")
            items.append(unquote(line[4:].strip()))
            continue
        match = re.fullmatch(r"([a-z_]+):(.*)", line)
        if match is None:
            raise ValueError(f"line {number}: unsupported YAML syntax")
        key, raw_value = match.groups()
        if key in metadata:
            raise ValueError(f"line {number}: duplicate key {key}")
        value = raw_value.strip()
        if value:
            metadata[key] = unquote(value)
            active_list = None
        else:
            metadata[key] = []
            active_list = key
    return ParsedCard(path=path, metadata=metadata, lines=lines, frontmatter_end=end)


def relation_lines(lines: list[str]) -> list[str]:
    """Only links under the relation heading participate in navigation."""
    try:
        index = lines.index("## 关联")
    except ValueError:
        return []
    relations = []
    for line in lines[index + 1 :]:
        if line.startswith("#"):
            break
        if line.strip():
            relations.append(line)
    return relations


def seminar_map(readme: Path) -> dict[str, str]:
    mapping: dict[str, str] = {}
    for line in readme.read_text(encoding="utf-8").splitlines():
        match = SEMINAR_BROWSE_RE.fullmatch(line)
        if match:
            mapping[match.group("slug")] = match.group("tag")
    return mapping


def segment_ids(path: Path, cache: dict[Path, set[str]]) -> set[str]:
    if path not in cache:
        found: set[str] = set()
        text = path.read_text(encoding="utf-8")
        for match in ID_COMMENT_RE.finditer(text):
            found.update(
                value
                for value in re.split(r"[\s,]+", match.group(1).strip())
                if SEGMENT_ID_RE.fullmatch(value)
            )
        cache[path] = found
    return cache[path]


def absent_book_dirs(repo_root: Path, seminar_tags: dict[str, str]) -> set[str]:
    """Recognize only explicit /texts/<slug>/ exclusions, never missing individual files."""
    ignore = repo_root / ".gitignore"
    if not ignore.is_file():
        return set()
    return {
        slug
        for slug in re.findall(r"^/texts/([^/\n]+)/$", ignore.read_text(encoding="utf-8"), re.M)
        if slug not in seminar_tags and not SEMINAR_SLUG_RE.match(slug)
        and not (repo_root / "texts" / slug).exists()
    }


def local_link_errors(
    line: str,
    repo_root: Path,
    anchor_cache: dict[Path, set[str]],
    card_path: Path,
    absent_books: dict[str, set[Path]],
) -> list[str]:
    errors: list[str] = []
    for match in LOCAL_LINK_RE.finditer(line):
        relative = Path(match.group("path"))
        target = repo_root / relative
        if (
            len(relative.parts) == 4
            and relative.parts[1] in absent_books
            and relative.parts[2] in {"original", "translation"}
        ):
            absent_books[relative.parts[1]].add(card_path)
            continue
        if not target.is_file():
            errors.append(f"local source path does not exist: {relative.as_posix()}")
            continue
        anchor = match.group("anchor")
        if anchor and anchor not in segment_ids(target, anchor_cache):
            errors.append(
                f"local source anchor {anchor} does not exist in {relative.as_posix()}"
            )
    return errors


def validate_card(
    card: ParsedCard,
    repo_root: Path,
    knowledge_dir: Path,
    seminar_tags: dict[str, str],
    anchor_cache: dict[Path, set[str]],
    card_cache: dict[Path, ParsedCard],
    require_card_links: bool,
    *,
    absent_books: dict[str, set[Path]] | None = None,
) -> list[str]:
    errors: list[str] = []
    if absent_books is None:
        absent_books = {}
    metadata = card.metadata

    expected_keys = ["title", "aliases", *REQUIRED_KEYS[1:]] if "aliases" in metadata else REQUIRED_KEYS
    if list(metadata) != expected_keys:
        errors.append(
            "frontmatter keys/order must be: title, optional aliases, " + ", ".join(REQUIRED_KEYS[1:])
        )
    if metadata.get("type") != "knowledge-card":
        errors.append("type must be knowledge-card")

    title = metadata.get("title")
    if not isinstance(title, str) or not title.strip():
        errors.append("title must be a non-empty scalar")

    if "aliases" in metadata:
        aliases = metadata["aliases"]
        if not isinstance(aliases, list) or not 1 <= len(aliases) <= 32:
            errors.append("aliases must be a non-empty list with at most 32 names")
        else:
            normalized = set()
            for alias in aliases:
                if not isinstance(alias, str) or not alias.strip() or len(alias) > 300 or any(ord(char) < 32 for char in alias):
                    errors.append("each alias must be a non-empty single-line name of at most 300 characters")
                    continue
                key = unicodedata.normalize("NFKC", alias).strip().casefold()
                if key in normalized:
                    errors.append("aliases must not contain duplicate names")
                normalized.add(key)

    verification = metadata.get("verification")
    if not isinstance(verification, str) or verification not in VERIFICATION_VALUES:
        errors.append(
            "verification must be one of: " + ", ".join(sorted(VERIFICATION_VALUES))
        )

    verified_at = metadata.get("verified_at")
    if not isinstance(verified_at, str) or not DATE_RE.fullmatch(verified_at):
        errors.append("verified_at must use YYYY-MM-DD")
    else:
        try:
            date.fromisoformat(verified_at)
        except ValueError:
            errors.append("verified_at is not a real calendar date")

    tags = metadata.get("tags")
    if not isinstance(tags, list):
        errors.append("tags must be a YAML list")
        tags = []
    else:
        if not 3 <= len(tags) <= 6:
            errors.append("tags must contain 3 to 6 entries")
        if len(tags) != len(set(tags)):
            errors.append("tags must not contain duplicates")
        for tag in tags:
            if not tag or not TAG_RE.fullmatch(tag):
                errors.append(f"tag contains unsupported characters: {tag!r}")
            if tag in FORBIDDEN_CARD_TAGS or tag.startswith("索引/"):
                errors.append(f"card must not use workflow/index tag: {tag}")
            replacement = DEPRECATED_TAG_ALIASES.get(tag)
            if replacement is not None:
                errors.append(f"deprecated tag {tag}; use {replacement}")
            if tag.startswith("研讨班"):
                continue
            if "/" not in tag:
                errors.append(f"non-seminar tag must use a known prefix: {tag}")
                continue
            prefix = tag.split("/", 1)[0]
            if prefix not in ALLOWED_TAG_PREFIXES:
                errors.append(f"unknown tag prefix: {prefix}")

        field_tags = [tag for tag in tags if tag.startswith("领域/")]
        if not field_tags:
            errors.append("tags must contain at least 1 controlled 领域/ entry")
        for field_tag in field_tags:
            if field_tag not in FIELD_TAGS:
                errors.append(f"unknown controlled field tag: {field_tag}")

    headings = [
        (index, line)
        for index, line in enumerate(card.lines[card.frontmatter_end + 1 :], start=card.frontmatter_end + 1)
        if line.startswith("#")
    ]
    heading_names = [line for _, line in headings]
    if heading_names != ["## 来源", "## 关联"]:
        errors.append("body headings must be exactly one ## 来源 followed by one ## 关联")
        return errors

    source_index = headings[0][0]
    relation_index = headings[1][0]
    body = [line for line in card.lines[card.frontmatter_end + 1 : source_index] if line.strip()]
    if not body:
        errors.append("knowledge body must not be empty")

    source_lines = [
        line for line in card.lines[source_index + 1 : relation_index] if line.strip()
    ]
    if not source_lines:
        errors.append("## 来源 must contain at least one source")
    for line in source_lines:
        if not line.startswith("- "):
            errors.append("each non-empty source line must start with '- '")
            continue
        is_local_original = "[[texts/" in line and "/original/" in line
        if LANGUAGE_NOTE_RE.search(line) is None and not is_local_original:
            errors.append(f"source must identify its language: {line}")
        errors.extend(local_link_errors(line, repo_root, anchor_cache, card.path, absent_books))

    relations = relation_lines(card.lines)
    if not relations:
        errors.append("## 关联 must contain at least one relation")

    seen_relations: set[str] = set()
    relation_tag_set: set[str] = set()
    translation_count = 0
    card_link_count = 0
    saw_translation = False
    for line in relations:
        translation_match = TRANSLATION_RELATION_RE.fullmatch(line)
        knowledge_match = KNOWLEDGE_RELATION_RE.fullmatch(line)
        if translation_match is None and knowledge_match is None:
            errors.append(f"invalid relation link: {line}")
            continue

        relation_key = line.split("|", 1)[0]
        if relation_key in seen_relations:
            errors.append(f"duplicate relation: {line}")
        seen_relations.add(relation_key)

        if knowledge_match is not None:
            card_link_count += 1
            if saw_translation:
                errors.append("knowledge-card links must precede translation links")
            relative_text = knowledge_match.group("path")
            label = knowledge_match.group("label")
            relative = Path(relative_text)
            target = (repo_root / relative).resolve()
            if target == card.path.resolve():
                errors.append("knowledge card must not link to itself")
                continue
            if target.parent != knowledge_dir.resolve():
                errors.append(f"knowledge relation must stay inside 知识库/: {relative_text}")
                continue
            if not target.is_file():
                errors.append(f"knowledge relation path does not exist: {relative_text}")
                continue
            try:
                if target not in card_cache:
                    card_cache[target] = parse_frontmatter(target)
                target_card = card_cache[target]
            except (OSError, ValueError) as error:
                errors.append(f"could not read related knowledge card {relative_text}: {error}")
                continue
            target_title = target_card.metadata.get("title")
            if label != target_title:
                errors.append(
                    f"knowledge relation label must equal target title {target_title!r}: {line}"
                )
            current_relative = card.path.resolve().relative_to(repo_root).as_posix()
            reciprocal = any(
                (match := KNOWLEDGE_RELATION_RE.fullmatch(target_line))
                and match.group("path") == current_relative
                for target_line in relation_lines(target_card.lines)
            )
            if not reciprocal:
                errors.append(f"knowledge relation is not reciprocal in {relative_text}")
            continue

        match = translation_match
        assert match is not None
        saw_translation = True
        translation_count += 1
        relative_text = match.group("path")
        anchor = match.group("anchor")
        label = match.group("label")
        relative = Path(relative_text)
        slug = relative_text.split("/")[1]
        is_seminar = slug in seminar_tags or SEMINAR_SLUG_RE.match(slug) is not None
        if is_seminar:
            if slug in seminar_tags:
                relation_tag_set.add(seminar_tags[slug])
            else:
                errors.append(f"README has no seminar browse mapping for relation slug: {slug}")
        if not anchor:
            if is_seminar:
                errors.append(f"seminar relation requires a segment ID: {line}")
            elif not label.strip():
                errors.append(f"book relation requires a chapter label: {line}")
        else:
            if label != anchor:
                errors.append(f"relation label must equal anchor: {line}")
            pattern = SEMINAR_ID if is_seminar else BOOK_ID
            if not re.fullmatch(pattern, anchor, re.IGNORECASE):
                errors.append(f"invalid relation segment ID: {anchor}")

        target = repo_root / relative
        if slug in absent_books:
            absent_books[slug].add(card.path)
        elif slug in {".", ".."} or not target.is_file():
            errors.append(f"relation path does not exist: {relative_text}")
        elif anchor and anchor not in segment_ids(target, anchor_cache):
            errors.append(f"relation anchor {anchor} does not exist in {relative_text}")
        elif not anchor and not segment_ids(target, anchor_cache):
            errors.append(f"book chapter has no segment IDs: {relative_text}")

    if translation_count == 0:
        errors.append("## 关联 must contain at least one translation link")
    if require_card_links and card_link_count == 0:
        errors.append("## 关联 must contain at least one related knowledge-card link")

    declared_seminar_tags = {tag for tag in tags if tag.startswith("研讨班")}
    if declared_seminar_tags != relation_tag_set:
        missing = sorted(relation_tag_set - declared_seminar_tags)
        extra = sorted(declared_seminar_tags - relation_tag_set)
        if missing:
            errors.append("missing seminar tags for relations: " + ", ".join(missing))
        if extra:
            errors.append("seminar tags without matching relations: " + ", ".join(extra))
    return errors


def resolve_cards(args: argparse.Namespace, knowledge_dir: Path) -> list[Path]:
    if args.paths:
        cards = [
            path if path.is_absolute() else args.repo_root / path
            for path in args.paths
        ]
    else:
        cards = sorted(knowledge_dir.glob("*.md"))
    return [path for path in cards if path.name != "README.md"]


def print_errors(path: Path, repo_root: Path, errors: Iterable[str]) -> None:
    try:
        label = path.relative_to(repo_root).as_posix()
    except ValueError:
        label = path.as_posix()
    for error in errors:
        print(f"ERROR {label}: {error}", file=sys.stderr)


def audit_relations(cards: list[ParsedCard], seminar_tags: dict[str, str]) -> bool:
    """Summarize validated, reciprocal links for the hand-maintained README sections."""
    linked = edges = seminar_ids = book_ids = chapters = 0
    books: dict[str, set[Path]] = defaultdict(set)
    gaps = []
    for card in cards:
        destinations = set()
        chapter_paths = set()
        anchored_paths = set()
        for line in relation_lines(card.lines):
            if match := KNOWLEDGE_RELATION_RE.fullmatch(line):
                destinations.add(match["path"])
                continue
            match = TRANSLATION_RELATION_RE.fullmatch(line)
            assert match is not None  # Structural validation ran first.
            path = match["path"]
            slug = path.split("/")[1]
            if slug in seminar_tags:
                seminar_ids += 1
                continue
            books[slug].add(card.path)
            if match["anchor"]:
                book_ids += 1
                anchored_paths.add(path)
            else:
                chapter_paths.add(path)
        for path in sorted(chapter_paths - anchored_paths):
            gaps.append(f"{card.path.name}: missing a same-chapter segment for {path}")
        chapters += len(chapter_paths)
        linked += bool(destinations)
        edges += len(destinations)

    if gaps:
        for gap in gaps:
            print(f"ERROR {gap}", file=sys.stderr)
        return False

    print(f"知识卡 {len(cards)} 张，已互链 {linked} 张，未互链 {len(cards) - linked} 张，"
          f"双向关系 {edges // 2} 组。")
    print(f"卡片所列精确译文分段 {seminar_ids + book_ids} 条，研讨班 {seminar_ids} 条，"
          f"书籍与文章 {book_ids} 条。另有篇章入口 {chapters} 条。")
    print(f"书籍与文章涉及 {len(set().union(*books.values()))} 张卡，{len(books)} 个文本目录。")
    for slug, paths in sorted(books.items()):
        print(f"  {slug}  {len(paths)} 张")
    return True


def main() -> int:
    args = arguments()
    repo_root = args.repo_root.resolve()
    knowledge_dir = (
        args.knowledge_dir
        if args.knowledge_dir.is_absolute()
        else repo_root / args.knowledge_dir
    )
    readme = knowledge_dir / "README.md"
    if not readme.is_file():
        print(f"ERROR knowledge-base README not found: {readme}", file=sys.stderr)
        return 2

    try:
        seminar_tags = seminar_map(readme)
        absent_books: dict[str, set[Path]] = {}
        if args.audit:
            absent_books = {slug: set() for slug in absent_book_dirs(repo_root, seminar_tags)}
    except OSError as error:
        print(f"ERROR could not read repository metadata: {error}", file=sys.stderr)
        return 2
    if not seminar_tags:
        print("ERROR README contains no seminar browse mappings", file=sys.stderr)
        return 2

    cards = resolve_cards(args, knowledge_dir)
    if not cards:
        print("ERROR no knowledge cards selected", file=sys.stderr)
        return 2

    failures = 0
    anchor_cache: dict[Path, set[str]] = {}
    card_cache: dict[Path, ParsedCard] = {}
    for path in cards:
        if not path.is_file():
            print_errors(path, repo_root, ["card file does not exist"])
            failures += 1
            continue
        try:
            card = parse_frontmatter(path)
        except (OSError, ValueError) as error:
            print_errors(path, repo_root, [str(error)])
            failures += 1
            continue
        card_cache[path.resolve()] = card
        errors = validate_card(
            card,
            repo_root,
            knowledge_dir,
            seminar_tags,
            anchor_cache,
            card_cache,
            args.require_card_links,
            absent_books=absent_books,
        )
        if errors:
            print_errors(path, repo_root, errors)
            failures += 1

    unavailable = [slug for slug, paths in absent_books.items() if paths]
    if unavailable:
        affected = len(set().union(*absent_books.values()))
        print(f"未完整核验。{affected} 张卡引用了未随仓库提供的本地书籍目录，"
              f"无法确认文件及段号。缺少 {len(unavailable)} 个目录，见 .gitignore。", file=sys.stderr)
        print(", ".join(sorted(unavailable)), file=sys.stderr)
    if failures:
        print(
            f"Knowledge-base validation failed: {failures} of {len(cards)} cards have errors.",
            file=sys.stderr,
        )
        return 1
    if args.audit and not audit_relations([card_cache[path.resolve()] for path in cards], seminar_tags):
        return 1
    if unavailable:
        return 3
    print(f"Knowledge-base validation passed: {len(cards)} cards.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
