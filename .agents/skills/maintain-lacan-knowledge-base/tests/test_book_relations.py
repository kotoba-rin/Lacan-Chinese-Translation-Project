"""Book chapters are valid destinations, but only explicit IDs yield backlinks."""

import argparse
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import search_local_corpus as search
import validate_knowledge_base as validator


class BookRelationTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.knowledge = self.root / "知识库"
        self.knowledge.mkdir()
        self.book = "texts/Écricts/translation/Article-12.md"
        self.chapter = f"[[{self.book}|《文集》罗马报告]]"
        self.anchor = f"[[{self.book}#ecrits-12-0098|ecrits-12-0098]]"
        for folder in ("original", "translation"):
            path = self.root / self.book.replace("translation", folder)
            path.parent.mkdir(parents=True)
            path.write_text(
                "<!-- id: ecrits-12-0097 -->\n"
                "<!-- ids: ecrits-12-0097 ecrits-12-0098 -->\n符契\n",
                encoding="utf-8",
            )

    def check(self, relations):
        card = self.knowledge / "符契.md"
        card.write_text(
            "---\ntitle: 符契\ntype: knowledge-card\nverification: 已核实\ntags:\n"
            "  - 领域/精神分析/能指言说与书写\n  - 概念/符契\n  - 语言/法语\n"
            "verified_at: 2026-12-13\n---\n\n符契。\n\n## 来源\n\n"
            "- [[texts/Écricts/original/Article-12.md#ecrits-12-0097|原文]]（法文）\n"
            f"\n## 关联\n\n{relations}\n",
            encoding="utf-8",
        )
        return validator.validate_card(
            validator.parse_frontmatter(card), self.root, self.knowledge,
            {"s1": "研讨班I"}, {}, {}, False,
        )

    def test_chapter_and_merged_book_segment(self):
        self.assertEqual(self.check(self.chapter), [])
        card = next(iter(search.load_cards(self.root).values()))
        self.assertEqual(card.translation_links, ())
        self.assertEqual(self.check(self.chapter + "\n" + self.anchor), [])
        for key in ("ecrits-12-0097", "ecrits-12-0098", self.book + "#ecrits-12-0098"):
            args = argparse.Namespace(repo_root=self.root, query=[], card=[], tag=[],
                                      segment=[key], include_originals=False,
                                      exact=True, depth=0, limit=5)
            self.assertEqual(search.search(args)["cards"][0]["title"], "符契")

    def test_missing_and_duplicate_destinations_fail(self):
        for invalid in (self.chapter.replace("12.md", "13.md"),
                        self.anchor.replace("0098", "9999"),
                        self.chapter + "\n" + self.chapter.replace("罗马报告", "报告")):
            self.assertTrue(self.check(invalid))

    def test_exact_id_ranks_above_other_links_to_the_merged_block(self):
        self.assertEqual(self.check(self.anchor), [])
        card = (self.knowledge / "符契.md").read_text(encoding="utf-8")
        (self.knowledge / "另一张.md").write_text(
            card.replace("符契", "另一张").replace("0098", "0097"), encoding="utf-8",
        )
        for code, title in (("0097", "另一张"), ("0098", "符契")):
            args = argparse.Namespace(repo_root=self.root, query=[], card=[], tag=[],
                                      segment=["ecrits-12-" + code], include_originals=False,
                                      exact=True, depth=0, limit=5)
            results = search.search(args)["cards"]
            self.assertEqual(len(results), 2)
            self.assertEqual(results[0]["title"], title)

    def test_seminar_still_requires_anchor_and_mapping(self):
        for slug in ("s1", "s42-not-mapped"):
            path = self.root / f"texts/{slug}/translation/Leçon-01.md"
            path.parent.mkdir(parents=True)
            path.write_text("<!-- id: s1-01-0001 -->\n正文\n", encoding="utf-8")
            errors = self.check(f"[[{path.relative_to(self.root)}|第一课]]")
            self.assertTrue(any("requires a segment ID" in e for e in errors))
            if slug != "s1":
                self.assertTrue(any("no seminar browse mapping" in e for e in errors))
