"""Distinguish structural errors, partial checkouts and complete link audits."""

from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


VALIDATOR = Path(__file__).resolve().parents[1] / "scripts" / "validate_knowledge_base.py"
CHAPTER = "[[texts/book/translation/A.md|第一章]]"
ANCHOR = "[[texts/book/translation/A.md#book-a-0001|book-a-0001]]"
SOURCE = "[[texts/book/original/A.md#book-a-0001|原文]]"


class RelationAuditTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.kb = self.root / "知识库"
        self.kb.mkdir()
        (self.kb / "README.md").write_text(
            "- `#研讨班I`：`texts/s1-test/translation/`\n", encoding="utf-8"
        )
        (self.root / ".gitignore").write_text("/texts/book/\n/texts/s1-test/\n", encoding="utf-8")
        self.card("甲", ANCHOR + "\n" + CHAPTER)

    def card(self, name, links, body="正文"):
        (self.kb / f"{name}.md").write_text(
            f"---\ntitle: {name}\ntype: knowledge-card\nverification: 已核实\ntags:\n"
            "  - 领域/哲学/古代哲学\n  - 概念/示例\n  - 语言/法语\n"
            f"verified_at: 2026-01-01\n---\n{body}\n## 来源\n- {SOURCE}（法文）\n"
            f"## 关联\n{links}\n", encoding="utf-8",
        )

    def install_book(self):
        for section in ("original", "translation"):
            path = self.root / "texts/book" / section / "A.md"
            path.parent.mkdir(parents=True)
            path.write_text("<!-- id: book-a-0001 -->\n正文\n", encoding="utf-8")

    def validate(self, expected, *args):
        result = subprocess.run(
            [sys.executable, "-B", str(VALIDATOR), "--repo-root", str(self.root), *args],
            capture_output=True, text=True,
        )
        self.assertEqual(result.returncode, expected, result.stderr)
        if expected:
            self.assertNotIn("validation passed", result.stdout)
        return result.stdout + result.stderr

    def test_complete_audit_counts_each_pair_once_and_keeps_unlinked_cards(self):
        self.install_book()
        self.card("甲", f"[[知识库/乙.md|乙]]\n{CHAPTER}\n{ANCHOR}")
        self.card("乙", f"[[知识库/甲.md|甲]]\n{ANCHOR}")
        self.card("丙", ANCHOR)
        report = self.validate(0, "--audit")
        for item in ("已互链 2 张", "未互链 1 张", "双向关系 1 组", "书籍与文章 3 条",
                     "篇章入口 1 条", "3 张卡，1 个文本目录"):
            self.assertIn(item, report)
        self.validate(2, "--audit", "知识库/甲.md")
        self.validate(1, "--require-card-links", "知识库/丙.md")

    def test_link_in_body_does_not_count_as_reciprocal(self):
        self.install_book()
        self.card("甲", f"[[知识库/乙.md|乙]]\n{ANCHOR}")
        self.card("乙", ANCHOR, body="[[知识库/甲.md|甲]]")
        self.assertIn("not reciprocal", self.validate(1, "知识库/甲.md"))

    def test_chapter_must_have_anchor_in_same_file_on_same_card(self):
        self.install_book()
        path = self.root / "texts/book/translation/B.md"
        path.write_text("<!-- id: book-b-0001 -->\n其他章\n", encoding="utf-8")
        self.card("甲", f"{CHAPTER}\n[[texts/book/translation/B.md#book-b-0001|book-b-0001]]")
        self.card("乙", ANCHOR)
        self.validate(0)
        self.assertIn("missing a same-chapter segment", self.validate(1, "--audit"))

    def test_audit_separates_unavailable_books_without_weakening_strict_validation(self):
        self.assertIn("path does not exist", self.validate(1))
        self.assertIn("1 张卡引用", self.validate(3, "--audit"))
        self.card("甲", ANCHOR.replace("book/", "typo/"))
        self.assertIn("texts/typo/", self.validate(1, "--audit"))
        self.card("甲", ANCHOR.replace("|book-a-0001", "|wrong"))
        self.assertIn("label must equal anchor", self.validate(1, "--audit"))
        self.card("甲", ANCHOR)
        (self.root / "texts/book").mkdir(parents=True)
        self.assertIn("path does not exist", self.validate(1, "--audit"))

    def test_ignored_seminar_still_requires_its_files(self):
        self.card("甲", "[[texts/s1-test/translation/A.md#s1-01-0001|s1-01-0001]]")
        self.assertIn("relation path does not exist: texts/s1-test/", self.validate(1, "--audit"))
