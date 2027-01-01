# 贡献指南

本项目采用 Markdown 直译模式、GitHub Pull Request 协作和 mdBook 发布。README 用于介绍项目本身；贡献指南集中说明分支、项目结构、文本格式、本地构建和 PR 约定。

## 分支说明

- `main`：主干分支，保留完整整理稿，包括译文、注释、术语说明、导读、校订说明和笔记等内容。
- `DEV`：脚本开发分支，针对 mdBook 页面功能适配进行开发迭代，完成后合并至 `main` 分支。

## 项目结构

- `texts/`：翻译协作源文件目录，长期维护原文、译文、术语表和原文关联图片。
- `texts/<seminar>/original/Leçon-xx.md`：按课时拆分的原文 Markdown，段落使用稳定 ID。
- `texts/<seminar>/translation/Leçon-xx.md`：对应课时的译文 Markdown，段落 ID 应与原文保持对应。
- `texts/<seminar>/notes/`：该期研讨班的阅读笔记和补充材料目录，每个材料单独放在一个 Markdown 文件中。
- `texts/<seminar>/original/assets/`：原文引用的图片资源。
- `texts/<seminar>/translation/assets/`：译文额外引用的图片资源。
- `texts/<seminar>/notes/assets/`：阅读笔记额外引用的图片资源。
- `texts/<seminar>/glossary.md`：该期研讨班的独立术语表。
- `texts/index.md`：mdBook 首页源文件，构建时生成到 `build/index.md`。
- `知识库/`：可独立阅读的知识卡目录；卡片在 `## 关联` 中连接知识卡与译文分段。
- `build/`：mdBook 临时生成展示层，由 `texts/`、`知识库/` 和 `scripts/build_from_texts.py` 生成，不提交到仓库。
- `scripts/requirements.txt`：Python 脚本依赖清单，CI 和本地环境使用同一个入口安装依赖。
- `book.toml`：维护 mdBook 配置。
- `book/`：mdBook 生成结果，不提交到仓库。

## 文本分层规则

本项目采用“协作源文件”和“发布展示层”分离的方式维护文本。

协作者主要编辑 `texts/`：

- 原文放在 `texts/<seminar>/original/`。
- 译文放在 `texts/<seminar>/translation/`。
- 原文和译文都按课时拆分为 `Leçon-xx.md`。
- 段落使用稳定 ID 对齐，例如同一段原文和译文都保留 `s8-01-0001` 这样的 ID。
- 阅读笔记和补充材料放在 `texts/<seminar>/notes/`，通过 Obsidian 双链或分段 ID 与译文互相引用。
- 每期研讨班的术语表维护在 `texts/<seminar>/glossary.md`。
- 知识卡维护在 `知识库/`；卡片到译文分段的 `## 关联` 是唯一维护入口，构建时自动生成分段到知识卡的反向入口。

`build/` 只作为 mdBook 的临时发布入口。构建发布页面时，脚本会把同一课的原文和译文按段落 ID 合成为 `build/<seminar>/Leçon-xx.md`。这样可以在 GitHub Pages 上同时打包原文和译文，并通过页面脚本提供“显示原文 / 隐藏原文”的阅读开关。

因此，日常翻译 PR 应修改 `texts/`；项目说明页修改根目录 `README.md`，贡献指南修改根目录 `CONTRIBUTING.md`，mdBook 首页修改 `texts/index.md`。`build/` 中的双语展示页由构建脚本重新生成，不提交到仓库，避免把协作源文件和发布格式混在一起。

## 原文与分段

1. 共同翻译原文以 Staferla 的 Word/DOCX 文本为准。
2. 图片内容、图注和图片在正文中的相对位置以 Word/DOCX 导出的 Markdown 为准。
3. Word/DOCX 中已经以图片形式存在的公式、图形和符号继续保留为图片引用。
4. 段落 ID 是原文和译文对齐、讨论和审阅的锚点。

分段 ID 通常类似 `s8-01-0001`，表示研讨班、课次和段落序号。评论、校验、交流和 PR 审阅时，请尽量用分段 ID 指明讨论对象，避免使用“上一段”“第三段”这类容易失效的描述。

## mdBook 相关资源

- 项目地址：[rust-lang/mdBook](https://github.com/rust-lang/mdBook)
- 使用文档：[mdBook Documentation](https://rust-lang.github.io/mdBook/)
- 下载地址：[mdBook Releases](https://github.com/rust-lang/mdBook/releases)

本项目不提交 mdBook 二进制文件，也不提交生成后的 `build/` 和 `book/` 目录。`bin/` 是本地工具目录，已加入 `.gitignore`；GitHub Actions 会在 CI 中下载 Linux 版 mdBook。本地使用时，请先安装 `mdbook` 并确保它在 `PATH` 中：

```bash
mdbook --version
```

常见安装方式：

```bash
cargo install mdbook
```

也可以从 [mdBook Releases](https://github.com/rust-lang/mdBook/releases) 下载对应系统的预编译二进制文件，解压后放到本机 `PATH` 中。

Python 脚本依赖由 `scripts/requirements.txt` 维护。当前脚本只使用 Python 标准库，仍建议使用同一命令初始化环境，方便后续新增依赖：

```bash
python3 -m pip install -r scripts/requirements.txt
```

## 生成发布展示层

首次构建前请按下方「维护共享阅读前端」初始化子模块。

`scripts/build_from_texts.py` 用来把长期维护的 `texts/` 内容合成为 mdBook 使用的 `build/` 展示层。日常翻译、校对和分段调整应优先修改 `texts/`；修改完成后再运行这个脚本重新生成 `build/`。

从全部 `texts/<seminar>/original/` 目录生成 `build/`：

```bash
python3 scripts/build_from_texts.py
```

只生成某一期研讨班：

```bash
python3 scripts/build_from_texts.py --seminar s8-le-transfert
```

一次只生成多期研讨班，可以重复传入 `--seminar`：

```bash
python3 scripts/build_from_texts.py \
  --seminar s8-le-transfert \
  --seminar s20-encore
```

只更新课文页面、不重写 `build/SUMMARY.md`：

```bash
python3 scripts/build_from_texts.py --seminar s8-le-transfert --skip-summary
```

生成 `build/` 后再打包 mdBook：

```bash
python3 scripts/build_from_texts.py
mdbook build
```

本地预览：

```bash
python3 scripts/build_from_texts.py
mdbook serve --open
```

### 维护共享阅读前端

本书通过 Git 子模块 `frontend/kotoba-rin-front` 锁定共享主题的版本。相对地址 `../kotoba-rin-front.git` 让 GitLab 检出使用同组的 GitLab 仓库，GitHub 检出使用同一组织的 GitHub 仓库。Git 根据当前分支的上游远端解析地址，没有上游或处于分离头指针状态时通常使用 `origin`。同时配置两个远端时，推送目标不影响本地解析。

首次检出、切换父仓库版本或变更上游后，先同步已有子模块的地址，再检出锁定版本。只有本地缺少对应提交时才需要下载。

```sh
git submodule sync -- frontend/kotoba-rin-front
git submodule update --init --checkout -- frontend/kotoba-rin-front
python3 frontend/build.py
python3 frontend/build.py --check
```

常规 Python 构建和 mdBook 预处理器都会核对父仓索引中的 gitlink 与子模块的实际版本，使用锁定的源码和本书的 `frontend/` 适配生成 `theme/` 中标有 Generated 的文件。Git 忽略这些文件。修改适配后可单独运行 `python3 frontend/build.py`，再用 `--check` 只读检查。单独运行读取主题文件的预览工具前，也请先生成主题。

更新公共代码时先将同一提交推送到共享仓库的 GitLab 和 GitHub，再把子模块检出到该提交。用 `git add -- frontend/kotoba-rin-front` 记录新版本，重新生成并测试。只提交版本指针和必要的适配修改，不提交生成的主题。不要运行子模块内的旧版 `sync.py`。

GitHub Actions 从 GitHub 检出前端，Jenkins 从 GitLab 检出。两者都按父仓库锁定的提交构建。已初始化的子模块支持离线重建。缺少源码、版本不符或子模块内有未提交的受跟踪修改时，构建会停止。Git 源码归档缺少子模块和索引，请使用 Git 检出构建。打包完成的 `book/` 可独立部署。

本书的卷课和段号规则在 `frontend/nav/`，标题、首页与课文排版在 `frontend/reader/`，预生成的显示控件和分享正文在 `frontend/toggle/`，知识卡回跳选择器与 MathJax 2 配置在 `frontend/ebook/`。统计脚本 `theme/lacan-analytics.js` 仅由本书加载。

## 输入目录约定

脚本读取以下文件：

- `texts/index.md`：可选。存在时会生成 `build/index.md`，作为 mdBook 首页。
- `texts/<seminar>/original/Leçon-xx.md`：必需。每个 `<!-- id: ... -->` 标记开始一个原文段落，直到下一个 ID 标记为止。
- `texts/<seminar>/translation/Leçon-xx.md`：可选。文件不存在时，该课原文仍会生成，译文位置显示 `[无对应译文]`。
- `texts/<seminar>/notes/*.md`：可选。每个文件生成一个阅读笔记页面。笔记中的分段 ID 会生成到对应译文段落的反向链接。
- `知识库/*.md`：可选。每张卡生成一个知识库页面；卡片 `## 关联` 中指向译文的分段 ID 会在对应译文段落底部生成“知识库”反向入口。
- `texts/<seminar>/original/assets/`：可选。原文图片会复制到 `build/<seminar>/assets/`。
- `texts/<seminar>/translation/assets/`：可选。译文额外图片也会复制到 `build/<seminar>/assets/`。
- `texts/<seminar>/notes/assets/`：可选。阅读笔记图片会复制到 `build/<seminar>/notes/assets/`。
- `texts/<seminar>/glossary.md`：可选。存在时会复制为 `build/<seminar>/glossary.md`。
- `texts/<seminar>/original/README.md`：可选。存在时脚本会优先用其中的标题生成 `build/<seminar>/README.md`。

`<seminar>` 必须使用目录 slug，例如 `s8-le-transfert`、`s20-encore`。`Leçon-xx.md` 的编号用于排序，建议保持两位数字，例如 `Leçon-01.md`。

## 原文格式

原文课文的基本结构如下：

```markdown
# Leçon 01 | 16 Novembre 1960

<!-- id: s8-01-0001 -->

原文第一段。

<!-- id: s8-01-0002 -->

原文第二段。
```

标题位于第一个段落 ID 之前。`## Notes` 及其后面的内容会被视为原文注释区，生成到页面底部的注释块里。

## 译文格式

译文同样使用 `<!-- id: ... -->` 标记。一个 ID 到下一个 ID 之间的内容是一个译文条目：

```markdown
<!-- id: s8-01-0001 -->

中文译文第一段。

<!-- id: s8-01-0002 -->

中文译文第二段。
```

译文分段规则：

- 两段之间有空行，视为不同 Markdown 段落。
- 只有换行但没有空行，仍视为同一个文本区块。
- 译文条目下方的引用区块会被视为对该译文条目的注释或笔记。

如果一个中文译文条目对应多个原文段落，在译文 ID 后添加 `<!-- ids: ... -->`：

```markdown
<!-- id: s8-01-0001 -->
<!-- ids: s8-01-0001 s8-01-0002 s8-01-0003 -->

这一个中文译文区块对应上面三个原文段落。
```

其中 `id` 是该译文条目的锚点，`ids` 是它实际覆盖的原文段落 ID 列表。生成页面时，这些原文段落会合并显示在同一个对照区块里。

如果某段已经确认暂不翻译，可以标记：

```markdown
<!-- id: s8-01-0004 -->
<!-- untranslated -->
```

页面会显示 `[未译]`。如果完全没有对应译文文件或译文 ID，页面会显示 `[无对应译文]`。

构建前会先检查每个原文、译文和阅读笔记文件中的 `<!-- id: ... -->` 锚点声明。同一个文件里如果出现重复 `id`，脚本会直接报错退出，并输出重复 ID 所在文件和行号。`<!-- ids: ... -->` 合并声明不算新的锚点。

## 阅读笔记和双向链接

每期研讨班可以在 `texts/<seminar>/notes/` 下维护阅读笔记和补充材料。每个材料单独一个 Markdown 文件，文件名建议使用可读 slug，例如 `platon-banquet.md` 或 `transfert-definition.md`。

阅读笔记可以用 frontmatter 标明关联分段：

```markdown
---
title: 柏拉图《会饮》背景
segments:
  - s8-01-0005
  - s8-01-0006
---

# 柏拉图《会饮》背景

这里讨论 [[s8-01-0005|第一处相关段落]]。
```

译文中可以通过 Obsidian 双链引入笔记：

```markdown
<!-- id: s8-01-0005 -->

这里是译文正文。参见 [[notes/platon-banquet|柏拉图《会饮》背景]]。
```

构建时，`[[notes/platon-banquet|柏拉图《会饮》背景]]` 会转换成指向阅读笔记页面的 mdBook 链接；`[[s8-01-0005|第一处相关段落]]` 会转换成指向对应课文段落锚点的链接。脚本也会根据阅读笔记中的分段 ID，在对应译文段落旁生成“相关阅读笔记”反向入口。

知识卡使用 `[[texts/<seminar>/translation/Leçon-xx.md#分段ID|分段ID]]` 在 `## 关联` 中连接译文语境。构建时，知识卡会生成到 `build/知识库/`，对应译文段落底部则以与“阅读笔记”相同的紧凑样式显示“知识库：卡片标题”。同一分段关联多张卡时会合并显示并去重；不需要在译文源文件中重复维护反向链接。

## 参读弗洛伊德

研讨班明确引用或讨论弗洛伊德的某一文本时，核对原句、病例细节或论证后，选取弗洛伊德全集汉译计划中最相关的段落。在当前译段和注释之后另起一行，前后留空行。每个目标单列一条，书名后简述该段内容。只提到人名或无法确定出处时，暂不加链接。

每课按译稿顺序只保留首次指向同一弗洛伊德段号的参读链接。即使后文换了说法或主题，也不重复添加。同一作品的不同段号可以分别关联，另一课也可以引用相同段号。

```markdown
> 参读弗洛伊德　[《释梦》· 释梦与梦的意义](obsidian://lct-segment?vault=Freud-Chinese-Translation-Project&id=freud-02-01-0295)
```

本地将两个 Obsidian 库分别命名为 `Lacan-Chinese-Translation-Project` 和 `Freud-Chinese-Translation-Project`，两边都启用支持跨库定位的 LCTPlugin。点击书名直达弗洛伊德双语阅读中的对应段落，从该段的“拉康研讨班引用”返回。本地链接只传库名和段号。弗洛伊德原译文以 `<!-- id: freud-02-01-0295 -->` 标记分段，原注续段也有独立段号。

增删参读链接、修改引用段落或更改弗洛伊德作品路径后，在本项目运行 `python3 scripts/check_freud_links.py --sources-only --write-backlinks`。此命令从并列存放的两个项目生成以下文件。

- 本项目的 `scripts/freud_works.json` 记录正卷与补遗卷各篇的相对路径。单独构建研讨班时，脚本按段号查表得到弗洛伊德网页路径。
- 弗洛伊德项目的 `references/lacan.json` 记录反向引用的卷次、课次、段号、主题和可提取的译文摘录。

两份索引都随各自项目保存。去掉 `--write-backlinks` 可只核对源文件和索引。

mdBook 按 WordPress 的同域路径生成 `/freud-gw/texts/…html#段号` 或 `/freud-gw/supplement/…html#段号`，返回链接使用 `/seminars/…html#段号`。重新构建两本书后，运行 `python3 scripts/check_freud_links.py` 核对网页和段落锚点，并在弗洛伊德项目运行 `python3 .github/scripts/check_book.py` 核对返回链接。

## 注释和笔记

译文条目中的连续引用区块会被单独分类：

```markdown
<!-- id: s8-01-0005 -->

这里是译文正文。

> 注：这里是译注。

> <!-- 笔记 -->
> 这里是段后笔记。
```

识别规则：

- 引用区块包含 `<!-- 笔记 -->` 时，强制归为“笔记”。
- 未显式标记的连续引用区块，其第一条非空内容以 `注` 开头，或者以 `【注】`、`[注]`、`（注` 这类形式开头，则整个引用区块归为“注释”。
- 其他引用区块归为“笔记”。
- 页面提供“原文 / 注释 / 笔记”三个开关。“笔记”开关控制段后笔记的显示，独立的阅读笔记链接始终保留。

## mdBook 公式规则

### 按源文件选择分隔符

**课文原文、译文（含段后注释和笔记）、独立阅读笔记和知识卡正文**沿用 Obsidian 写法。[构建脚本](./scripts/build_from_texts.py) 中的 `convert_obsidian_latex_math()` 只转换公式分隔符，不校验 LaTeX 命令。下表按各阶段的实际反斜线数书写。

| 类型 | 协作源文件 | `build/` 中的 mdBook 输入 | HTML 中交给 MathJax 的文本 |
| --- | --- | --- | --- |
| 行内 | `$S_1$` | `\\(S_1\\)` | `\(S_1\)` |
| 独立成行 | `$$\frac{S_1}{S_2}$$` | `\\[\frac{S_1}{S_2}\\]` | `\[\frac{S_1}{S_2}\]` |

**首页 `texts/index.md` 和分卷术语表 `texts/<seminar>/glossary.md`** 跳过公式转换，直接采用表中“mdBook 输入”一列的写法。其他文件已有的 `\\(...\\)`、`\\[...\\]` 可以保留。只改源文件，不手改 `build/` 或 `book/`。

[mdBook 官方文档](https://rust-lang.github.io/mdBook/format/mathjax.html) 使用双反斜线，因为 Markdown 会去掉 `\(...\)` 和 `\[...\]` 中的单反斜线。未经转换的 `$...$` 不会触发行内公式排版。[MathJax 默认设置](https://docs.mathjax.org/en/v2.7/options/preprocessors/tex2jax.html) 能识别完整保留到 HTML 的 `$$...$$`，但 mdBook 不保证这种写法。

### 多行公式与转义

行内公式要在同一行内配对，内容非空。块级公式可写成一行，也可让首尾的 `$$` 各占一行，公式内不留空行。段后引用带有 `>` 前缀，脚本不会把 `> $$` 识别为多行块的边界，宜写成 `> $$\neg(P\land\neg Q)$$`。

```markdown
$$
\begin{aligned}
a &= b+c \\\\
d &= e+f
\end{aligned}
$$
```

- `\frac`、`\neg` 等命令只写一个反斜线。`aligned`、`cases`、`pmatrix` 等环境中，TeX 换行符 `\\` 在 Markdown 里写成 `\\\\`。`array` 和 `aligned` 也可用 `\cr` 换行。
- Markdown 会先处理标点转义。要显示花括号可写 `\lbrace x \rbrace`，要留窄空格可写 `\thinspace`。直接写 `\,` 会留下逗号。
- 多个下标若被解析成斜体，可在 `_` 两侧加空格，如 `\underbrace{P} _ {\text{有 A}} \land \underbrace{Q} _ {\text{有 B}}`。
- 普通文本中的美元符号写 `\$`。展示源码用行内反引号或围栏代码块，其中的公式不会排版。舞台提示和校订提示保留普通文本，原 Word 中已有的公式图片保留图片引用。

### 支持范围与验证

[CI](./.github/workflows/mdbook.yml) 使用 mdBook 0.5.2。[book.toml](./book.toml) 在 `[output.html]` 下启用 `mathjax-support = true`，浏览器从 CDN 加载 MathJax 2.7.1（含 AMS）。它只支持部分 TeX/LaTeX 数学语法，可用命令见 [MathJax 2.7 命令表](https://docs.mathjax.org/en/v2.7/tex.html#supported-latex-commands)，留意表中标注的扩展。不要写 LaTeX 文档导言或依赖 `\usepackage`。

- 常用写法有 `$a^2$`、`$\sqrt{5}$`、`$\not S\mathbin{\lozenge}a$` 和 `$\neg P\lor Q$`。按底本保留符号区别，不把斜杠和上横线互换。
- [主题配置](./frontend/ebook/mathjax.hbs) 已加载 `cancel.js`，可直接写 `$\cancel{S}$`。画圆圈可用 `$\require{enclose}\enclose{circle}{A}$`。当前版本不识别小写 `\rule`，需要撑高时可用 `\vphantom{\frac{1}{2}}`。

按[本地预览步骤](#生成发布展示层)重新生成页面，再在浏览器检查对应段落。构建成功只说明 HTML 已生成。若公式仍显示源码，先核对上表的两个转换步骤，检查公式中间是否插入了 `<em>` 等标签，再确认 MathJax 和扩展加载成功。遇到红色命令名，核对命令大小写和所需扩展。

## PR 协作

1. 内容校订基于 `main` 分支创建修改分支；mdBook 页面功能或脚本开发基于 `DEV` 分支创建修改分支。
2. 只修改与本次校订相关的课次、图片和术语表，优先修改 `texts/` 中的协作源文件。
3. 涉及关键术语、句法判断、版本差异或大段重译时，在 PR 说明中写明理由。
4. 新增图片放入对应研讨班目录的 `assets/`，正文中使用相对路径，例如 `![](assets/example.png)`。
5. 项目说明页修改根目录 `README.md`，贡献指南修改根目录 `CONTRIBUTING.md`，mdBook 首页修改 `texts/index.md`。
6. 新增课次时修改 `texts/` 中的源文件结构，并运行 `python3 scripts/build_from_texts.py` 检查生成结果。
7. 提交 PR 后等待 GitHub Actions 的 mdBook 构建检查。

## 注意事项

- `build/` 是展示层，可以由脚本重建；长期维护内容应放在 `texts/`。
- 修改 `texts/` 后，提交前建议运行 `python3 scripts/build_from_texts.py && mdbook build`。
- 只想降低 PR 噪音时，可以用 `--seminar` 限定本次修改涉及的研讨班。
- 如果修改了研讨班目录结构、课次文件、标题或术语表，通常不要使用 `--skip-summary`，让脚本同步更新 `build/SUMMARY.md`。

## GitHub Pages 发布

`.github/workflows/mdbook.yml` 会在 PR 中构建检查 mdBook，并在 `main` 分支推送后构建 `book/` 并发布到 GitHub Pages。

在仓库设置中需要将 Pages 的构建来源设置为 **GitHub Actions**，并允许 `main` 分支部署到 `github-pages` 环境。

## 文库项目元数据

根目录的 `lctp-project.json` 维护本库的显示名、语言、卷名、可选篇名与分组、术语表路径和公开同步地址。保留稳定的项目编号、目录名和文件名。调整卷目时一并核对原译文配对。知识卡标题、标签、别名和摘录仍由文库快照从原文件提取。

提交到 `main` 后，流水线在同步正文时核对与当前 `main` 对应的 `reading` 快照，更新[共享目录](https://kotoba-rin.com/wp-json/lctp/v1/catalog)中的本项目，并回读验证。其他项目和跨库关联由共享目录保留。
