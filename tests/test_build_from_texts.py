import importlib.util
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
SCRIPT_PATH = ROOT / "scripts" / "build_from_texts.py"

spec = importlib.util.spec_from_file_location("build_from_texts", SCRIPT_PATH)
build_from_texts = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = build_from_texts
spec.loader.exec_module(build_from_texts)


class FreudReferenceTest(unittest.TestCase):
    def test_lesson_rejects_repeated_target_even_with_a_different_label(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "Leçon-01.md"
            first = (
                "<!-- id: s1-01-0005 -->\n\n正文\n\n"
                "> 参读弗洛伊德　[《释梦》· 梦的解释](obsidian://lct-segment?vault=Freud-Chinese-Translation-Project"
                "&id=freud-02-01-0295)\n"
            )
            second = first.replace("0005", "0006").replace("梦的解释", "另一处讨论")
            path.write_text(first + "\n" + second, encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Duplicate Freud reference freud-02-01-0295"):
                build_from_texts.parse_translation(path)
            path.write_text(first + "\n" + second.replace("0295", "0296"), encoding="utf-8")
            entries = build_from_texts.parse_translation(path)
            self.assertEqual([len(entry.freud_links) for entry in entries], [1, 1])

    def test_vault_reference_stays_with_merged_translation_and_outside_prose(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "Leçon-01.md"
            path.write_text(
                "<!-- id: s1-01-0001 -->\n<!-- ids: s1-01-0001 s1-01-0002 -->\n\n"
                "正文[注]\n\n> [注] 译注\n\n"
                "> 参读弗洛伊德　[《释梦》· 梦的解释](obsidian://lct-segment?vault=Freud-Chinese-Translation-Project"
                "&id=freud-02-01-0003)\n\n<!-- id: s1-01-0003 -->\n\n后段\n",
                encoding="utf-8",
            )
            first, second = build_from_texts.parse_translation(path)
        rendered = build_from_texts.render_translation_entry(first)
        self.assertEqual(rendered.body, "正文[注]")
        self.assertIn("译注", rendered.notes)
        self.assertEqual(rendered.commentary, "")
        self.assertEqual(second.freud_links, [])
        html = "\n".join(build_from_texts.render_parallel_block(first.paragraph_ids, [], rendered))
        self.assertIn('id="s1-01-0002"', html)
        self.assertIn('href="/freud-gw/texts/02_GW-II-III_1900-1901/translation/'
                      '01-Die-Traumdeutung-1900.html#freud-02-01-0003"', html)
        self.assertNotIn("obsidian:", html)

    def test_supplement_and_non_ascii_filename(self):
        self.assertEqual(
            build_from_texts.freud_reader_href("freud-nb-44-0030"),
            "/freud-gw/supplement/19_GW-Nachtragsband_1885-1938/translation/"
            "44-Originalnotizen-zu-einem-Fall-von-Zwangsneurose-Rattenmann-1907-1908.html#freud-nb-44-0030",
        )
        self.assertIn("02-%C3%9Cber", build_from_texts.freud_reader_href("freud-02-02-0001"))

    def test_reject_missing_id_and_unsafe_or_wrong_work_path(self):
        for target in ("texts/v/translation/example.md", "freud-99-99-9999", "freud-02-01-0003&file=a"):
            with self.subTest(target=target), self.assertRaises(ValueError):
                build_from_texts.freud_reader_href(target)
        for path in ("//other.host/a.md", "texts/../translation/title.md",
                     "texts/02_GW-II-III_1900-1901/translation/02-Wrong-1900.md"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                build_from_texts.freud_reader_href("freud-02-01-0003", {"freud-02-01": path})

    def test_old_block_links_and_mistyped_plugin_links_cannot_leak_into_book(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "Leçon-01.md"
            for uri in ("open?vault=Freud-Chinese-Translation-Project&file=foo%23%5Efreud-02-01-0003",
                        "lct-segment?vault=Wrong&id=freud-02-01-0003"):
                path.write_text("<!-- id: s1-01-0001 -->\n\n正文\n\n> 参读弗洛伊德　[《释梦》](obsidian://" + uri + ")\n",
                                encoding="utf-8")
                with self.assertRaisesRegex(ValueError, "Malformed Freud reference"):
                    build_from_texts.parse_translation(path)


class DuplicateIdValidationTest(unittest.TestCase):
    def test_duplicate_id_markers_raise_with_file_and_line_numbers(self):
        source = "\n".join(
            [
                "# Leçon 01",
                "",
                "<!-- id: s8-01-0001 -->",
                "",
                "第一段。",
                "",
                "<!-- id: s8-01-0001 -->",
                "",
                "重复段。",
            ]
        )

        with self.assertRaises(build_from_texts.DuplicateIdError) as context:
            build_from_texts.validate_unique_id_markers(
                source,
                Path("texts/s8-le-transfert/translation/Leçon-01.md"),
            )

        message = str(context.exception)
        self.assertIn("texts/s8-le-transfert/translation/Leçon-01.md", message)
        self.assertIn("s8-01-0001", message)
        self.assertIn("lines 3, 7", message)

    def test_grouped_ids_comment_does_not_count_as_duplicate_anchor(self):
        source = "\n".join(
            [
                "# Leçon 01",
                "",
                "<!-- id: s8-01-0001 -->",
                "<!-- ids: s8-01-0001 s8-01-0002 -->",
                "",
                "合并译文。",
            ]
        )

        build_from_texts.validate_unique_id_markers(
            source,
            Path("texts/s8-le-transfert/translation/Leçon-01.md"),
        )


class TranslationCommentaryBuildTest(unittest.TestCase):
    def test_annotation_and_commentary_controls_have_distinct_labels(self):
        controls = "\n".join(build_from_texts.render_controls())
        self.assertIn('data-lacan-toggle="notes" checked> 注释</label>', controls)
        self.assertIn('data-lacan-toggle="commentary" checked> 笔记</label>', controls)

    def test_source_quotation_stays_in_body_with_notes_and_legacy_commentary(self):
        entry = build_from_texts.TranslationEntry(
            anchor_id="s8-01-0001",
            paragraph_ids=["s8-01-0001"],
            content='正文。\n\n<div class="text-quotation">\n\n“引文。”\n\n</div>\n\n'
            '> [注1] 原文注释。\n\n> 我想到的个人笔记。\n\n'
            '> <!-- 笔记 -->\n> 明确标记的笔记。',
        )
        rendered = build_from_texts.render_translation_entry(entry)
        self.assertIn('class="text-quotation"', rendered.body)
        self.assertIn('“引文。”', rendered.body)
        self.assertNotIn('“引文。”', rendered.commentary)
        self.assertIn('[注1] 原文注释。', rendered.notes)
        self.assertIn('我想到的个人笔记。', rendered.commentary)
        self.assertIn('明确标记的笔记。', rendered.commentary)

    def test_variant_note_labels_and_source_anchor_remain_notes(self):
        for text in ('> [译注1] 译注。', '> 〔原文注4〕原注。', '> 〔出版说明〕说明。',
                     '> <span id="Rank2801" class="anchor"></span>\n>\n> [注6] 原注。'):
            with self.subTest(text=text):
                self.assertTrue(build_from_texts.note_like_quote(text.splitlines()))

    def test_explicit_commentary_marker_overrides_note_like_prefix(self):
        with tempfile.TemporaryDirectory() as tmp:
            translation = Path(tmp) / "Leçon-01.md"
            translation.write_text(
                "\n".join(
                    [
                        "# Leçon 01",
                        "",
                        "<!-- id: s17-01-0001 -->",
                        "",
                        "译文正文。",
                        "",
                        "> <!-- 笔记 -->",
                        "> 注：这一段明确标记为笔记。",
                    ]
                )
                + "\n",
                encoding="utf-8",
            )

            entry = build_from_texts.parse_translation(translation)[0]
            rendered = build_from_texts.render_translation_entry(entry)

            self.assertIn("注：这一段明确标记为笔记。", rendered.commentary)
            self.assertNotIn("注：这一段明确标记为笔记。", rendered.notes)


class SiteAssetsBuildTest(unittest.TestCase):
    def test_write_summary_syncs_homepage_assets(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            old_texts_dir = build_from_texts.TEXTS_DIR
            old_texts_index = build_from_texts.TEXTS_INDEX
            old_build_dir = build_from_texts.BUILD_DIR
            build_from_texts.TEXTS_DIR = tmp_path / "texts"
            build_from_texts.TEXTS_INDEX = build_from_texts.TEXTS_DIR / "index.md"
            build_from_texts.BUILD_DIR = tmp_path / "build"

            try:
                assets = build_from_texts.TEXTS_DIR / "assets"
                assets.mkdir(parents=True)
                (assets / "community.png").write_bytes(b"current")
                build_from_texts.TEXTS_INDEX.write_text(
                    "# 首页\n\n![交流群](assets/community.png)\n",
                    encoding="utf-8",
                )

                stale_assets = build_from_texts.BUILD_DIR / "assets"
                stale_assets.mkdir(parents=True)
                (stale_assets / "stale.png").write_bytes(b"stale")

                build_from_texts.write_summary()

                output_assets = build_from_texts.BUILD_DIR / "assets"
                self.assertTrue((output_assets / "community.png").exists())
                self.assertEqual(
                    (output_assets / "community.png").read_bytes(),
                    b"current",
                )
                self.assertFalse((output_assets / "stale.png").exists())
            finally:
                build_from_texts.TEXTS_DIR = old_texts_dir
                build_from_texts.TEXTS_INDEX = old_texts_index
                build_from_texts.BUILD_DIR = old_build_dir


class ReadingNotesBuildTest(unittest.TestCase):
    def test_build_without_notes_source_omits_notes_page_and_links(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            old_texts_dir = build_from_texts.TEXTS_DIR
            old_texts_index = build_from_texts.TEXTS_INDEX
            old_build_dir = build_from_texts.BUILD_DIR
            build_from_texts.TEXTS_DIR = tmp_path / "texts"
            build_from_texts.TEXTS_INDEX = build_from_texts.TEXTS_DIR / "index.md"
            build_from_texts.BUILD_DIR = tmp_path / "build"

            try:
                slug = "s17-l-envers-de-la-psychanalyse"
                seminar = build_from_texts.TEXTS_DIR / slug
                (seminar / "original").mkdir(parents=True)
                (seminar / "translation").mkdir()
                (seminar / "original" / "Leçon-01.md").write_text(
                    "# Leçon 01\n\n<!-- id: s17-01-0001 -->\n\nTexte original.\n",
                    encoding="utf-8",
                )
                (seminar / "translation" / "Leçon-01.md").write_text(
                    "# Leçon 01\n\n<!-- id: s17-01-0001 -->\n\n译文正文。\n",
                    encoding="utf-8",
                )
                stale_notes = build_from_texts.BUILD_DIR / slug / "notes"
                stale_notes.mkdir(parents=True)
                (stale_notes / "stale.md").write_text("# 旧笔记\n", encoding="utf-8")

                build_from_texts.build_seminar(slug)
                build_from_texts.write_summary()

                output_dir = build_from_texts.BUILD_DIR / slug
                seminar_readme = (output_dir / "README.md").read_text(encoding="utf-8")
                summary = (build_from_texts.BUILD_DIR / "SUMMARY.md").read_text(encoding="utf-8")

                self.assertFalse((output_dir / "notes").exists())
                self.assertNotIn("[阅读笔记](notes/)", seminar_readme)
                self.assertNotIn(f"[阅读笔记]({slug}/notes/README.md)", summary)
            finally:
                build_from_texts.TEXTS_DIR = old_texts_dir
                build_from_texts.TEXTS_INDEX = old_texts_index
                build_from_texts.BUILD_DIR = old_build_dir

    def test_builds_notes_pages_wiki_links_and_lesson_backlinks(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            old_texts_dir = build_from_texts.TEXTS_DIR
            old_texts_index = build_from_texts.TEXTS_INDEX
            old_build_dir = build_from_texts.BUILD_DIR
            build_from_texts.TEXTS_DIR = tmp_path / "texts"
            build_from_texts.TEXTS_INDEX = build_from_texts.TEXTS_DIR / "index.md"
            build_from_texts.BUILD_DIR = tmp_path / "build"

            try:
                seminar = build_from_texts.TEXTS_DIR / "s8-le-transfert"
                (seminar / "original").mkdir(parents=True)
                (seminar / "translation").mkdir()
                (seminar / "notes").mkdir()
                (seminar / "original" / "README.md").write_text(
                    "# S8 原文\n\n- 标题：Le transfert\n",
                    encoding="utf-8",
                )
                (seminar / "original" / "Leçon-01.md").write_text(
                    "\n".join(
                        [
                            "# Leçon 01",
                            "",
                            "<!-- id: s8-01-0001 -->",
                            "",
                            "Texte original.",
                        ]
                    )
                    + "\n",
                    encoding="utf-8",
                )
                (seminar / "translation" / "Leçon-01.md").write_text(
                    "\n".join(
                        [
                            "# Leçon 01",
                            "",
                            "<!-- id: s8-01-0001 -->",
                            "",
                            "译文正文。",
                            "",
                            "[[notes/material|阅读笔记]]",
                            "",
                            "> 译者说明。",
                        ]
                    )
                    + "\n",
                    encoding="utf-8",
                )
                (seminar / "notes" / "README.md").write_text(
                    "\n".join(
                        [
                            "# 自定义阅读资料与笔记目录",
                            "",
                            "## ReadingList",
                            "",
                            "- 《会饮篇》",
                            "",
                            "## 阅读笔记目录",
                            "",
                            "| 笔记 | 对应译文段落 |",
                            "| --- | --- |",
                            "| [材料一](material.md) | "
                            "[s8-01-0001](../translation/Leçon-01.md#s8-01-0001) |",
                        ]
                    )
                    + "\n",
                    encoding="utf-8",
                )
                (seminar / "notes" / "material.md").write_text(
                    "\n".join(
                        [
                            "---",
                            "title: 材料一",
                            "segments:",
                            "  - s8-01-0001",
                            "---",
                            "# 材料一",
                            "",
                            "这里讨论 [[s8-01-0001|第一段]]。",
                        ]
                    )
                    + "\n",
                    encoding="utf-8",
                )
                stale_output_dir = build_from_texts.BUILD_DIR / "s8-le-transfert"
                (stale_output_dir / "notes").mkdir(parents=True)
                (stale_output_dir / "notes" / "stale.md").write_text(
                    "# 旧笔记\n",
                    encoding="utf-8",
                )
                (stale_output_dir / "assets").mkdir()
                (stale_output_dir / "assets" / "old.png").write_bytes(b"old")

                build_from_texts.build_seminar("s8-le-transfert")
                build_from_texts.write_summary()

                lesson = (build_from_texts.BUILD_DIR / "s8-le-transfert" / "Leçon-01.md").read_text(
                    encoding="utf-8"
                )
                note = (
                    build_from_texts.BUILD_DIR / "s8-le-transfert" / "notes" / "material.md"
                ).read_text(encoding="utf-8")
                notes_index = (
                    build_from_texts.BUILD_DIR / "s8-le-transfert" / "notes" / "README.md"
                ).read_text(encoding="utf-8")
                summary = (build_from_texts.BUILD_DIR / "SUMMARY.md").read_text(encoding="utf-8")

                self.assertIn('class="reading-note-links"', lesson)
                self.assertIn('<a href="notes/material.md">材料一</a>', lesson)
                self.assertNotIn("[阅读笔记](notes/material.md)", lesson)
                self.assertNotIn("<ul>", lesson)
                self.assertLess(lesson.index("译文正文。"), lesson.index('class="reading-note-links"'))
                self.assertLess(lesson.index('class="commentary-block"'), lesson.index('class="reading-note-links"'))
                self.assertIn("[第一段](../Leçon-01.md#s8-01-0001)", note)
                self.assertIn("[s8-01-0001](../Leçon-01.md#s8-01-0001)", note)
                self.assertIn("# 自定义阅读资料与笔记目录", notes_index)
                self.assertIn("## ReadingList", notes_index)
                self.assertIn("[材料一](material.md)", notes_index)
                self.assertIn(
                    "[s8-01-0001](../Leçon-01.md#s8-01-0001)",
                    notes_index,
                )
                self.assertNotIn("../translation/", notes_index)
                self.assertIn("[阅读笔记](s8-le-transfert/notes/README.md)", summary)
                self.assertFalse(
                    (build_from_texts.BUILD_DIR / "s8-le-transfert" / "notes" / "stale.md").exists()
                )
                self.assertFalse(
                    (build_from_texts.BUILD_DIR / "s8-le-transfert" / "assets" / "old.png").exists()
                )
            finally:
                build_from_texts.TEXTS_DIR = old_texts_dir
                build_from_texts.TEXTS_INDEX = old_texts_index
                build_from_texts.BUILD_DIR = old_build_dir

    def test_seminar_readme_links_to_rendered_notes_directory(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            old_build_dir = build_from_texts.BUILD_DIR
            build_from_texts.BUILD_DIR = tmp_path / "build"

            try:
                seminar = tmp_path / "texts" / "s8-le-transfert"
                (seminar / "original").mkdir(parents=True)
                (seminar / "notes").mkdir()
                (seminar / "original" / "README.md").write_text(
                    "# S8 原文\n\n- 标题：Le transfert\n",
                    encoding="utf-8",
                )

                readme = build_from_texts.render_seminar_readme(
                    "s8-le-transfert",
                    seminar,
                )

                self.assertIn("[阅读笔记](notes/)", readme)
                self.assertNotIn("[阅读笔记](notes/README.md)", readme)
            finally:
                build_from_texts.BUILD_DIR = old_build_dir


class KnowledgeBaseBuildTest(unittest.TestCase):
    def test_knowledge_card_links_to_published_glossary(self):
        card = build_from_texts.KNOWLEDGE_DIR / "Trieb.md"
        self.assertEqual(
            build_from_texts.convert_obsidian_wiki_links(
                "[[texts/s8-le-transfert/glossary.md|术语表]]", card
            ),
            "[术语表](../s8-le-transfert/glossary.md)",
        )

    def test_unpublished_book_citations_keep_labels_and_segment_ids(self):
        card = build_from_texts.KNOWLEDGE_DIR / "符契.md"
        source = (
            "[[texts/Écricts/original/Article-12.md#ecrits-12-0097|罗马报告]]\n"
            "[[texts/Écricts/translation/Article-12.md#ecrits-12-0097|ecrits-12-0097]]\n"
            "[[texts/Écricts/translation/Article-12.md|《文集》]]\n"
        )
        self.assertEqual(
            build_from_texts.convert_obsidian_wiki_links(source, card),
            "罗马报告 (`ecrits-12-0097`)\necrits-12-0097\n《文集》\n",
        )

    def test_knowledge_index_links_to_rendered_seminar_homepages(self):
        with tempfile.TemporaryDirectory() as tmp:
            kb = Path(tmp) / "知识库"
            kb.mkdir()
            readme = kb / "README.md"
            card = kb / "卡片.md"
            unchanged = (
                "[书籍](../texts/grafias-de-eros/translation/)\n"
                "[课文](../texts/s8-le-transfert/translation/Leçon-01.md#s8-01-0001)\n"
                "`[译文](../texts/s8-le-transfert/translation/)`\n"
            )
            source = (
                "# 知识库\n\n"
                "| [译文](../texts/s8-le-transfert/translation/) |\n"
                "| [译文](../texts/s19b-le-savoir-du-psychanalyste/translation/) |\n\n"
                + unchanged
            )
            readme.write_text(source, encoding="utf-8")
            card.write_text(source, encoding="utf-8")
            with patch.object(build_from_texts, "KNOWLEDGE_DIR", kb):
                index = build_from_texts.render_knowledge_page(readme, "知识库")
                self.assertEqual(
                    index,
                    "# 知识库\n\n"
                    "| [译文](../s8-le-transfert/index.html) |\n"
                    "| [译文](../s19b-le-savoir-du-psychanalyste/index.html) |\n\n"
                    + unchanged,
                )
                self.assertEqual(build_from_texts.render_knowledge_page(card, "卡片"), source)
                self.assertEqual(readme.read_text(encoding="utf-8"), source)

    def test_builds_knowledge_pages_and_segment_backlinks_like_reading_notes(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            old_texts_dir = build_from_texts.TEXTS_DIR
            old_texts_index = build_from_texts.TEXTS_INDEX
            old_build_dir = build_from_texts.BUILD_DIR
            had_knowledge_dir = hasattr(build_from_texts, "KNOWLEDGE_DIR")
            old_knowledge_dir = getattr(build_from_texts, "KNOWLEDGE_DIR", None)
            build_from_texts.TEXTS_DIR = tmp_path / "texts"
            build_from_texts.TEXTS_INDEX = build_from_texts.TEXTS_DIR / "index.md"
            build_from_texts.BUILD_DIR = tmp_path / "build"
            build_from_texts.KNOWLEDGE_DIR = tmp_path / "知识库"

            try:
                slug = "s8-le-transfert"
                seminar = build_from_texts.TEXTS_DIR / slug
                (seminar / "original").mkdir(parents=True)
                (seminar / "translation").mkdir()
                (seminar / "notes").mkdir()
                (seminar / "original" / "Leçon-01.md").write_text(
                    "\n".join(
                        [
                            "# Leçon 01",
                            "",
                            "<!-- id: s8-01-0001 -->",
                            "",
                            "Premier paragraphe.",
                            "",
                            "<!-- id: s8-01-0002 -->",
                            "",
                            "Deuxième paragraphe.",
                        ]
                    )
                    + "\n",
                    encoding="utf-8",
                )
                (seminar / "translation" / "Leçon-01.md").write_text(
                    "\n".join(
                        [
                            "# Leçon 01",
                            "",
                            "<!-- id: s8-01-0001 -->",
                            "",
                            "第一段译文。",
                            "",
                            "> <!-- 笔记 -->",
                            "> 第一段笔记。",
                            "",
                            "<!-- id: s8-01-0002 -->",
                            "",
                            "第二段译文。",
                        ]
                    )
                    + "\n",
                    encoding="utf-8",
                )
                (seminar / "notes" / "material.md").write_text(
                    "\n".join(
                        [
                            "---",
                            "title: 阅读材料",
                            "segments:",
                            "  - s8-01-0001",
                            "---",
                            "# 阅读材料",
                            "",
                            "笔记正文。",
                        ]
                    )
                    + "\n",
                    encoding="utf-8",
                )

                build_from_texts.KNOWLEDGE_DIR.mkdir()
                (build_from_texts.KNOWLEDGE_DIR / "README.md").write_text(
                    "---\ntitle: 项目知识库\ntype: index\n---\n\n# 项目知识库\n",
                    encoding="utf-8",
                )
                (build_from_texts.KNOWLEDGE_DIR / "对象 a.md").write_text(
                    "\n".join(
                        [
                            "---",
                            "title: 对象 a",
                            "type: knowledge-card",
                            "verification: 已核实",
                            "tags:",
                            "  - 研讨班VIII",
                            "  - 领域/精神分析",
                            "  - 概念/对象a",
                            "verified_at: 2026-07-30",
                            "---",
                            "",
                            "对象 a 的知识卡正文。",
                            "",
                            "## 来源",
                            "",
                            "- [[texts/s8-le-transfert/translation/Leçon-01.md#s8-01-0002|仅作为来源出现的第二段]]",
                            "",
                            "## 关联",
                            "",
                            "[[texts/s8-le-transfert/translation/Leçon-01.md#s8-01-0001|s8-01-0001]]",
                        ]
                    )
                    + "\n",
                    encoding="utf-8",
                )

                with patch.object(
                    sys,
                    "argv",
                    [str(SCRIPT_PATH), "--seminar", slug],
                ):
                    build_from_texts.main()

                lesson = (
                    build_from_texts.BUILD_DIR / slug / "Leçon-01.md"
                ).read_text(encoding="utf-8")
                knowledge_page_path = (
                    build_from_texts.BUILD_DIR / "知识库" / "对象 a.md"
                )
                self.assertTrue(knowledge_page_path.exists())
                knowledge_page = knowledge_page_path.read_text(encoding="utf-8")
                summary = (build_from_texts.BUILD_DIR / "SUMMARY.md").read_text(
                    encoding="utf-8"
                )

                first_segment = lesson[
                    lesson.index('id="s8-01-0001"') : lesson.index(
                        'id="s8-01-0002"'
                    )
                ]
                second_segment = lesson[lesson.index('id="s8-01-0002"') :]
                self.assertIn('class="reading-note-links"', first_segment)
                self.assertIn(
                    'class="reading-note-links knowledge-card-links"',
                    first_segment,
                )
                self.assertIn(
                    '<span class="reading-note-links-title">知识库</span>',
                    first_segment,
                )
                self.assertIn(
                    '<a href="../知识库/对象%20a.md">对象 a</a>',
                    first_segment,
                )
                self.assertLess(
                    first_segment.index('class="commentary-block"'),
                    first_segment.index('aria-label="相关阅读笔记"'),
                )
                self.assertLess(
                    first_segment.index('aria-label="相关阅读笔记"'),
                    first_segment.index('aria-label="相关知识库"'),
                )
                self.assertNotIn("knowledge-card-links", second_segment)

                self.assertTrue(knowledge_page.startswith("# 对象 a\n"))
                self.assertNotIn("type: knowledge-card", knowledge_page)
                self.assertIn(
                    "[s8-01-0001](../s8-le-transfert/Leçon-01.md#s8-01-0001)",
                    knowledge_page,
                )
                self.assertIn("- [知识库](知识库/README.md)", summary)
                self.assertIn("  - [对象 a](知识库/对象%20a.md)", summary)
                self.assertEqual(summary.count("(知识库/README.md)"), 1)
            finally:
                build_from_texts.TEXTS_DIR = old_texts_dir
                build_from_texts.TEXTS_INDEX = old_texts_index
                build_from_texts.BUILD_DIR = old_build_dir
                if had_knowledge_dir:
                    build_from_texts.KNOWLEDGE_DIR = old_knowledge_dir
                else:
                    del build_from_texts.KNOWLEDGE_DIR


if __name__ == "__main__":
    unittest.main()
