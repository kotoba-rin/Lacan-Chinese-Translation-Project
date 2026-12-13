from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "sync_readme_stats.py"
TABLE = """\
| 研讨班 | 卡片总数 | 已有知识卡互链 | 卡片目录 | 译文目录 |
| --- | ---: | ---: | --- | --- |
| I · *L'étude* | 9 | 8 | [定位](#seminar-i) | [译文](../texts/s1-test/translation/) |
| XIXb · *Autre* | 7 | 6 | [定位](#seminar-xixb) | [译文](../texts/s19b-test/translation/) |
"""
INDEX = """\
<!-- BEGIN GENERATED SEMINAR CARD INDEX -->
旧目录
<!-- END GENERATED SEMINAR CARD INDEX -->
"""
README = f"""\
---
updated: 2026-01-01
---
<!-- BEGIN GENERATED CATEGORY INDEX -->
<!-- END GENERATED CATEGORY INDEX -->

人工书目（99 张）
{TABLE}
- `#研讨班I`：`texts/s1-test/translation/`
- `#研讨班XIXb`：`texts/s19b-test/translation/`

{INDEX}
人工审计（99 张）
当前共收录 0 张知识卡；其中旧计数。同一卡片可以关联多个研讨班。
- `已核实`：0 张；
- `部分准确`：0 张；
- `需更正`：0 张；
- `解释性延伸`：0 张。
"""


class SeminarIndexTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.readme = self.root / "知识库" / "README.md"
        self.readme.parent.mkdir()
        self.readme.write_text(README, encoding="utf-8")
        for name, title, extra_tag, link in [
            ("one", "alpha", "研讨班XIXb", "[[知识库/two.md|ALPHA]]"),
            ("two", "ALPHA", "概念/测试", "[[知识库/one.md|alpha]]"),
            ("other", "Beta", "概念/测试", ""),
        ]:
            (self.readme.parent / f"{name}.md").write_text(
                f"---\ntitle: {title}\ntype: knowledge-card\nverification: 已核实\n"
                f"tags:\n  - 研讨班I\n  - {extra_tag}\n  - 领域/哲学/古代哲学\n"
                "verified_at: 2026-01-01\n---\n\n[[知识库/one.md|alpha]]\n"
                "## 来源\n- [[知识库/two.md|ALPHA]]（法文）\n"
                f"## 关联\n{link}\n[[texts/s1-test/translation/Test.md#s1-01-0001|s1-01-0001]]\n",
                encoding="utf-8",
            )

    def sync(self, mode, expected_code=0):
        result = subprocess.run(
            [sys.executable, "-B", str(SCRIPT), "--repo-root", str(self.root),
             "--date", "2026-02-01", mode],
            text=True, capture_output=True,
        )
        self.assertEqual(result.returncode, expected_code, result.stderr)
        if expected_code == 2:
            self.assertIn("ERROR", result.stderr)
            self.assertNotIn("Traceback", result.stderr)
        return self.readme.read_text(encoding="utf-8")

    def test_counts_sorted_lists_and_independent_drift(self):
        self.assertEqual(self.sync("--check", 1), README)
        updated = self.sync("--write")
        table = TABLE.replace("9 | 8", "3 | 2").replace("7 | 6", "1 | 1")
        self.assertIn("人工书目（99 张）\n" + table, updated)
        self.assertIn("人工审计（99 张）", updated)
        self.assertIn("updated: 2026-02-01", updated)
        self.assertIn("带 `研讨班XIXb` 标签的有 1 张", updated)
        index = updated.split("<!-- BEGIN GENERATED SEMINAR CARD INDEX -->")[1]
        self.assertIn("研讨班 I · <em>L'étude</em></strong>（3 张；2 张已有知识卡互链）", index)
        self.assertIn(
            "- [alpha](<./one.md>)\n- [ALPHA](<./two.md>)\n- [Beta](<./other.md>)", index,
        )
        self.assertIn('<a id="seminar-xixb"></a>', index)
        self.assertIn("../texts/s19b-test/translation/\n\n- [alpha](<./one.md>)", index)
        self.assertEqual(self.sync("--check"), updated)
        self.assertEqual(self.sync("--write"), updated)
        for stale in [updated.replace(table, TABLE), updated.replace("<em>Autre</em>", "旧标题")]:
            self.readme.write_text(stale, encoding="utf-8")
            self.assertEqual(self.sync("--check", 1), stale)
            self.assertEqual(self.sync("--write"), updated)

    def test_incomplete_or_inconsistent_inputs_never_write(self):
        mapping = "- `#研讨班I`：`texts/s1-test/translation/`"
        row = TABLE.splitlines()[-1]
        for old, new in [
            (INDEX, ""),
            (INDEX, INDEX + INDEX),
            ("<!-- END GENERATED SEMINAR CARD INDEX -->", ""),
            ("<!-- END GENERATED CATEGORY INDEX -->", ""),
            (TABLE, ""),
            ("#seminar-i)", "#seminar-ii)"),
            ("../texts/s1-test/", "../texts/s2-wrong/"),
            ("#研讨班XIXb", "#研讨班II"),
            (mapping, f"{mapping}\n{mapping}"),
            ("#研讨班XIXb", "#研讨班I"),
            (row, ""),
            (row, f"{row}\n{row}"),
        ]:
            with self.subTest(old=old, new=new):
                broken = README.replace(old, new)
                self.readme.write_text(broken, encoding="utf-8")
                self.assertEqual(self.sync("--write", 2), broken)

    def test_read_only_diff_isolated_to_generated_changes(self):
        expected = self.sync("--write")
        stale = expected.replace("3 | 2 | [定位]", "3 | 1 | [定位]").replace("2026-02-01", "2026-01-01")
        self.readme.write_text(stale, encoding="utf-8")
        for mode, code in [("--check", 1), ("--write", 2)]:
            result = subprocess.run(
                [sys.executable, "-B", str(SCRIPT), "--repo-root", str(self.root), mode, "--diff"],
                text=True, capture_output=True,
            )
            self.assertEqual(result.returncode, code)
            self.assertEqual(self.readme.read_text(encoding="utf-8"), stale)
            if mode == "--check":
                self.assertIn("-| I · *L'étude* | 3 | 1 |", result.stdout)
                self.assertIn("+| I · *L'étude* | 3 | 2 |", result.stdout)
                self.assertNotIn("updated:", result.stdout)

    def test_legacy_readme_without_table_or_seminar_index(self):
        self.readme.write_text(README.replace(TABLE, "").replace(INDEX, ""), encoding="utf-8")
        updated = self.sync("--write")
        self.assertNotIn("GENERATED SEMINAR", updated)
        self.assertIn("带 `研讨班I` 标签的有 3 张", updated)
        self.assertEqual(self.sync("--check"), updated)


if __name__ == "__main__":
    unittest.main()
