# 检索与证据

在仓库根目录设置 `kb=.agents/skills/maintain-lacan-knowledge-base/scripts`。以下均为只读命令。已知段号时先反查，已知卡名时先读卡，概念检索再逐层扩大范围。用户指定仅本地或仅某一文本时遵守该范围。

## 从译文分段反查

```bash
python3 -B "$kb/search_local_corpus.py" --segment s19b-07-0264 --depth 0 --brief
rg -n -C 3 -F 's19b-07-0264' texts/s19b-*/{original,translation}/Leçon-07.md
rg -n '^\[\[texts/.*/translation/.*#s19b-07-026[2-5]\|' 知识库 -g '*.md'
```

以这组真实文件练习辨认三种编号，再按现场结果交付。

| 看到的线索 | 能确认什么 |
| --- | --- |
| 原文 `id: s19b-07-0264` | 可定位本次要核对的原段 |
| 译文 `id: s19b-07-0262` 及 `ids:` 中的 `0262` 至 `0265` | 几段共用一块译文，输出的主 ID 可以与所查 ID 不同 |
| 《0.999…为什么等于1》链接 `0264` 与 `0265` | “反向关联分段”直接命中所查 ID |
| 《康托尔定理与幂集》只链 `0265` | “译文反向链接”可从同一合并块找到它，不能据此说该卡引用 `0264` |

书籍、文章也用 `--segment`。版本或段号有歧义时传完整的 **译文** 路径与锚点。目录沿用仓库实际拼写，勿自行纠正。例如《文集》用 `Écricts`。

```bash
python3 -B "$kb/search_local_corpus.py" \
  --segment 'texts/Écricts/translation/Article-12.md#ecrits-12-0097' --depth 0 --brief
rg -n -F '#ecrits-12-0097|ecrits-12-0097]]' 知识库 -g '!README.md'
if test -d texts/Écricts; then
  rg -n -F 'ecrits-12-0097' texts/Écricts/{original,translation}/Article-12.md
fi
```

部分书籍、文章目录只在本机存在，见根目录 `.gitignore`。若出现“本地译文未定位”，查 JSON 的 `unresolved_segments`。脚本会按卡片记录的精确 ID 或完整路径反查，无法从缺失文件推导合并关系。列表里仍可能出现这些卡关联的其他译段。报告“卡片有此链接，译文未核验”，不要据此写新事实。资料在本地时，`rg` 默认跳过被忽略的目录，可指定实际文件或仅在授权的目录内加 `--no-ignore`。

在每张候选卡的 `## 关联` 核实相应路径和 ID。篇章入口、正文论述或 `## 来源` 中的同号原文都不能单独建立译文反查。未命中时先搜 `id:` 和 `ids:`、其他版本、实际文件和链接，区分译文缺失、无精确关联和没有搜到关键词。

## 从关键词、别名或标签查重

按中文名、别译、外文拼写、词形和常见误写分轮搜索。对短语保留两个词核，允许少量插字。例如“四话语”也查“四种话语”，人名可查 `鲍德里亚|博德里亚|Baudrillard`。先宽后窄，零命中时换词复查。

```bash
rg -n -i -C 2 -g '知识库/*.md' -g '!README.md' -g 'texts/*/translation/*.md' \
  -- '四.{0,2}话语|quatre discours' 知识库 texts
python3 -B "$kb/search_local_corpus.py" --query '四话语' --query 'quatre discours' --depth 0 --limit 5 --brief
python3 -B "$kb/search_local_corpus.py" --tag '概念/言说' --depth 1 --limit 5 --brief
```

- `--query` 扫描标题、标签、整份卡和译段。全文命中可能来自别名、来源或链接，译段可能只命中注释。正则交给 `rg`。
- `--card` 匹配标题、文件名或路径。已知文件时给完整路径并加 `--exact`。多个参数或重复种子合并候选并加权，不取交集。
- `--exact` 关闭插字和近似拼写，仍可命中子串和去标点、空格后的写法。`--tag` 还可按层级前缀匹配。比如 `研讨班I` 也会命中 `研讨班II`。严格统计请核对 YAML 的 `tags` 整项，或从下面的结果排除非标签行。

```bash
rg -l -g '*.md' -g '!README.md' '^  - 研讨班I$' 知识库
```

## 看链接与候选数

```bash
python3 -B "$kb/search_local_corpus.py" --card '知识库/空洞言说与充实言说.md' --exact --depth 1 --limit 6 --brief
rg -n -F '[[知识库/空洞言说与充实言说.md|' 知识库 -g '!README.md'
```

1. `--depth 0` 停止卡片间扩展，仍含译文反查及返回卡所链译段。默认 `1`，需要第二轮邻卡时才用 `2`。
2. “显式卡片链接”会沿任一方向遍历。声称双向前逐一核对双方的 `## 关联`。共享精确分段、人物、作品或概念 TAG 只提供候选。领域权重较低，共享研讨班标签不扩展邻卡。
3. `--brief` 每项最多展示两条理由。去掉它可查看摘要和链接，换成 `--json` 可交接完整的返回项。用 `cards[].translation_links` 核对实际锚点，`translation_segments[].aliases` 包括主 ID 和合并编号。
4. `--limit` 默认每组 12 项。JSON 的 `counts` 按 `cards`、`translation_segments`、`original_hits` 给出 `total`、`returned`、`truncated`。译段候选只含直接命中及**已返回卡片**带出的去重译段。需要穷举时先放宽卡片上限，再核对各组是否截断。不要把排名或返回数当作相关性结论。

## 原文与外部资料

做跨语料检索时，用法语词族、异体拼写和相邻概念补搜全部底本。原文目录也可能包含其他语种、书籍、文章和说明页。

```bash
rg -n -i -C 3 -g 'texts/*/original/*.md' -- 'tessère|tessera' texts
python3 -B "$kb/search_local_corpus.py" --query 'tessère' --include-originals --exact --depth 0 --limit 5 --brief
```

`--include-originals` 仅配合 `--query` 逐行搜原文。JSON 的 `originals_searched=false` 表示未搜。核对原文时读取该文本的版本说明（如有 `original/README.md`）、完整原段、邻段、译段和卡片来源。不把单行摘要或另一版同号段落当作原句。

按问题范围补查外部资料。用户要求外查、事实可能变化或本地证据不足时，按对象选用法、德、英及相关原始语言，优先原典、学术版本、专业词典和机构材料。打开实际来源核对，外部拉康引文尽量回到本地法语底本。若限本地、找不到或无法访问，明确缺口。

交付时先回答问题，再列直接证据的卡片路径、文本路径和分段 ID。另列显式互链、同块或 TAG 推导、解释性延伸。外部依据附标题、URL、语言和所支持的陈述。涉及覆盖范围时列出查询词、已检索的层次和截断情况。
