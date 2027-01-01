import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

with patch.object(sys, "path", [str(Path(__file__).resolve().parents[1] / "scripts"), *sys.path]):
    from check_freud_links import freud_catalog, paragraph_preview


class FreudPreviewTest(unittest.TestCase):
    def test_excerpt_includes_only_translation_prose(self):
        block = """<!-- ids: s1-01-0005 s1-01-0006 -->

**正文**[注]中的[引文](https://example.org)

> [注] 译者注释

> <!-- 笔记 -->
> 私人笔记

> 参读弗洛伊德　[《释梦》· 梦的解释](obsidian://lct-segment?vault=Freud-Chinese-Translation-Project&id=freud-02-01-0295)
"""
        self.assertEqual(paragraph_preview(block), "正文中的引文")

    def test_omit_notes_or_unrenderable_markup_and_limit_length(self):
        for text in ("> [注] 注释", "<!-- id: s1-01-0005 -->\n\n> 仅有笔记", "[[内部链接]]"):
            self.assertEqual(paragraph_preview(text), "")
        self.assertEqual(paragraph_preview("段" * 150), "段" * 120 + "…")

class FreudCatalogTest(unittest.TestCase):
    def test_scope_is_gw_volumes_but_bad_ids_still_fail_inside_them(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for volume in ("texts/s8-le-transfert", "supplement/19_GW-Nachtragsband_1885-1938"):
                path = root / volume / "translation/01-Test.md"
                path.parent.mkdir(parents=True)
                path.write_text("<!-- id: s8-01-0001 -->", encoding="utf-8")
                if volume.startswith("texts/"):
                    self.assertEqual(freud_catalog(root), ({}, set()))
                else:
                    with self.assertRaisesRegex(ValueError, "malformed Freud"):
                        freud_catalog(root)

    def test_uses_hidden_id_even_for_quoted_continuations(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = root / "texts/02_GW-II-III_1900-1901/translation/01-Test.md"
            path.parent.mkdir(parents=True)
            text = "<!-- id: freud-02-01-0003 -->\n\n正文\n\n> <!-- id: freud-02-01-0004 -->\n> 续注\n"
            path.write_text(text, encoding="utf-8")
            works, ids = freud_catalog(root)
            self.assertEqual(works, {"freud-02-01": path.relative_to(root).as_posix()})
            self.assertEqual(ids, {"freud-02-01-0003", "freud-02-01-0004"})
            for bad in (text, "^freud-02-01-0003", '<a id="freud-02-01-0004"></a>'):
                path.write_text(text + bad, encoding="utf-8")
                with self.assertRaises(ValueError):
                    freud_catalog(root)
