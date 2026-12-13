from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest


SCRIPT_DIR = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPT_DIR))

import search_local_corpus as corpus_search  # noqa: E402


CARD_TEMPLATE = """\
---
title: {title}
type: knowledge-card
verification: 已核实
tags:
  - 研讨班XVII
  - 领域/精神分析
  - 概念/四种话语
verified_at: 2026-07-28
---

{body}

## 来源

- [Source](https://example.com)（法文；测试）

## 关联

{card_link}
[[texts/s17-test/translation/Leçon-01.md#s17-01-0001|s17-01-0001]]
"""


class SearchLocalCorpusTests(unittest.TestCase):
    def run_search(self, root: Path, *args: str) -> str:
        return subprocess.run(
            [sys.executable, "-B", str(SCRIPT_DIR / "search_local_corpus.py"),
             "--repo-root", str(root), *args],
            capture_output=True, text=True, check=True,
        ).stdout

    def make_repo(self) -> tuple[tempfile.TemporaryDirectory[str], Path]:
        temporary = tempfile.TemporaryDirectory()
        root = Path(temporary.name)
        (root / "知识库").mkdir()
        (root / "texts/s17-test/translation").mkdir(parents=True)
        (root / "texts/s17-test/original").mkdir(parents=True)
        (root / "texts/s17-test/translation/Leçon-01.md").write_text(
            "<!-- id: s17-01-0001 -->\n拉康的四种话语。\n",
            encoding="utf-8",
        )
        (root / "texts/s17-test/original/Leçon-01.md").write_text(
            "<!-- id: s17-01-0001 -->\nLes quatre discours.\n",
            encoding="utf-8",
        )
        (root / "知识库/四种话语.md").write_text(
            CARD_TEMPLATE.format(
                title="四种话语",
                body="四种话语通过四分之一转位形成。",
                card_link="[[知识库/分析家话语.md|分析家话语]]\n",
            ),
            encoding="utf-8",
        )
        (root / "知识库/分析家话语.md").write_text(
            CARD_TEMPLATE.format(
                title="分析家话语",
                body="分析家话语是四种话语之一。",
                card_link="[[知识库/四种话语.md|四种话语]]\n",
            ),
            encoding="utf-8",
        )
        return temporary, root

    def test_fuzzy_query_returns_query_plan_and_matches_inserted_character(self) -> None:
        temporary, root = self.make_repo()
        self.addCleanup(temporary.cleanup)
        args = argparse.Namespace(
            repo_root=root,
            query=["四话语"],
            card=[],
            tag=[],
            segment=[],
            include_originals=False,
            exact=False,
            depth=1,
            limit=5,
            json=False,
        )

        result = corpus_search.search(args)

        self.assertEqual(result["cards"][0]["title"], "四种话语")
        self.assertIn("query_plan", result)
        pattern = result["query_plan"][0]["fuzzy_regex"]
        self.assertIsNotNone(re.search(pattern, "四种话语"))

    def test_fuzzy_name_matching_tolerates_one_transliteration_character(self) -> None:
        quality = corpus_search.match_quality(
            "波德里亚",
            "鲍德里亚《拟像与仿真》",
            fuzzy=True,
            allow_edit_distance=True,
        )

        self.assertEqual(quality, "fuzzy-spelling")

    def test_explicit_card_link_is_traversed_bidirectionally(self) -> None:
        temporary, root = self.make_repo()
        self.addCleanup(temporary.cleanup)
        args = argparse.Namespace(
            repo_root=root,
            query=[],
            card=["四种话语"],
            tag=[],
            segment=[],
            include_originals=False,
            exact=False,
            depth=1,
            limit=5,
            json=False,
        )

        result = corpus_search.search(args)
        related = next(item for item in result["cards"] if item["title"] == "分析家话语")

        self.assertTrue(
            any(reason.startswith("显式卡片链接:") for reason in related["reasons"])
        )

    def test_counts_apply_card_limit_before_expanding_translation_links(self) -> None:
        temporary, root = self.make_repo()
        self.addCleanup(temporary.cleanup)
        # Only the second card points to 0002. A direct match on 0003 still counts.
        other = root / "知识库/分析家话语.md"
        other.write_text(other.read_text(encoding="utf-8").replace("0001", "0002"), encoding="utf-8")
        with (root / "texts/s17-test/translation/Leçon-01.md").open("a", encoding="utf-8") as file:
            file.write("<!-- id: s17-01-0002 -->\n另一段。\n<!-- id: s17-01-0003 -->\n独立命中。\n")
        with (root / "texts/s17-test/original/Leçon-01.md").open("a", encoding="utf-8") as file:
            file.write("Encore des discours.\n")

        args = ("--card", "四种话语", "--query", "四分之一转位", "--query", "独立命中", "--query", "discours",
                "--include-originals", "--exact")
        limited = json.loads(self.run_search(root, *args, "--limit", "1", "--json"))
        self.assertTrue(limited["originals_searched"])
        for key in ("cards", "translation_segments", "original_hits"):
            self.assertEqual(limited["counts"][key], {"total": 2, "returned": 1, "truncated": True})
            self.assertEqual(len(limited[key]), 1)
        self.assertEqual(limited["cards"][0]["title"], "四种话语")
        self.assertEqual(limited["translation_segments"][0]["segment_id"], "s17-01-0003")
        self.assertIn("独立命中", limited["translation_segments"][0]["snippet"])
        self.assertIn("Les quatre discours.", limited["original_hits"][0]["snippet"])
        full = json.loads(self.run_search(root, *args, "--limit", "3", "--json"))
        self.assertEqual(full["counts"]["translation_segments"],
                         {"total": 3, "returned": 3, "truncated": False})
        brief = self.run_search(root, *args, "--limit", "1", "--brief")
        self.assertIn("1/2，已截断", brief)
        self.assertIn("仅从返回的知识卡扩展", brief)

    def test_originals_skipped_or_no_hits(self) -> None:
        temporary, root = self.make_repo()
        self.addCleanup(temporary.cleanup)
        for args in (("--card", "四种话语", "--include-originals"), ("--query", "discours")):
            skipped = json.loads(self.run_search(root, *args, "--json"))
            self.assertFalse(skipped["originals_searched"])
            self.assertIn("本地原文（未检索）", self.run_search(root, *args, "--brief"))
        args = ("--query", "absent", "--include-originals")
        no_hits = json.loads(self.run_search(root, *args, "--json"))
        self.assertTrue(no_hits["originals_searched"])
        self.assertEqual(no_hits["counts"]["original_hits"],
                         {"total": 0, "returned": 0, "truncated": False})
        self.assertIn("本地原文命中（0/0）", self.run_search(root, *args, "--brief"))

    def test_brief_keeps_locations_and_omits_snippets_and_links(self) -> None:
        temporary, root = self.make_repo()
        self.addCleanup(temporary.cleanup)
        args = ("--query", "四种话语", "--query", "discours", "--include-originals")
        brief = self.run_search(root, *args, "--brief")
        self.assertIn("知识库/四种话语.md", brief)
        self.assertIn("标题 literal: 四种话语", brief)
        self.assertIn("texts/s17-test/translation/Leçon-01.md#s17-01-0001:1", brief)
        self.assertIn("texts/s17-test/original/Leçon-01.md#s17-01-0001:2", brief)
        self.assertIn("译文 literal: 四种话语", brief)
        self.assertLessEqual(max(line.count(" · ") for line in brief.splitlines()), 1)
        verbose = self.run_search(root, *args)
        for detail in ("查询计划", "card-links:", "translation-links:", "拉康的四种话语。", "Les quatre discours."):
            self.assertIn(detail, verbose)
            self.assertNotIn(detail, brief)

    def test_frontmatter_and_relation_matches_are_not_called_body_matches(self) -> None:
        temporary, root = self.make_repo()
        self.addCleanup(temporary.cleanup)
        for term in ("已核实", "分析家话语.md"):
            results = json.loads(self.run_search(root, "--query", term, "--exact", "--depth", "0", "--json"))
            card = next(item for item in results["cards"] if item["title"] == "四种话语")
            self.assertEqual(card["reasons"], [f"卡片全文 literal: {term}"])


if __name__ == "__main__":
    unittest.main()
