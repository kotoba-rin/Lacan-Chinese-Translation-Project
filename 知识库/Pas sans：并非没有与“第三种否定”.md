---
title: Pas sans：并非没有与“第三种否定”
aliases:
  - pas sans
  - 并非没有
type: knowledge-card
verification: 部分准确
tags:
  - 研讨班X
  - 研讨班XIV
  - 研讨班XV
  - 领域/语言符号与文献/语言学与语法
  - 概念/否定
  - 概念/对象a
verified_at: 2026-12-18
---

法语 *pas sans* 译作“并非没有”或“不无”。要读懂“A 并非没有 B”，可以先读 *A sans B*：“有 A，同时却没有 B”。外层的“并非”排除的是这整个情形。**“没有 B 就没有 A”给出了 A 成立的条件，却没有断言 A 已经存在。**

**两次否定各管到哪里？** 以“他出门必带伞”（*Il ne sort pas sans son parapluie.*）为例。对同一个人、同一时刻，记 $P$ 为“他出门”，$Q$ 为“他带着伞”。早晨出门没带伞，下午才拿起伞，早晨那一次仍是反例。“没有”只否定 $Q$；“同时”是合取（$\land$），把两个判断连成 $P\land\neg Q$；“并非”再否定整个括号。按经典逻辑，用德·摩根律展开：

$$
\neg(P\land\neg Q)
\equiv\neg P\lor\neg\neg Q
\equiv\neg P\lor Q
\equiv(P\Rightarrow Q).
$$

若写成 $P\land\neg\neg Q$，就等于断言“他这次出门了，而且带着伞”。原句只给出一条规则。已知他确实出门，才可据此推出他带着伞；他拿着伞站在门厅里，却未必出门。于是 $Q$ 是 $P$ 的必要条件，可以逆否为 $\neg Q\Rightarrow\neg P$，不能倒过来断言 $Q\Rightarrow P$。

**为什么是 B 包含 A？** 把考察范围内的所有情形记作 $\Omega$，每个点 $x$ 代表一种情形。令 $\mathcal A=\lbrace x\in\Omega\mid P(x)\rbrace$，$\mathcal B=\lbrace x\in\Omega\mid Q(x)\rbrace$。从一次判断过渡到“每次都如此”，须排除整个论域中的反例：

$$
\neg\exists x\in\Omega\,\bigl(P(x)\land\neg Q(x)\bigr)
\iff \forall x\in\Omega\,\bigl(P(x)\Rightarrow Q(x)\bigr).
$$

$$
\mathcal A\setminus\mathcal B=\mathcal A\cap\mathcal B^{c}=\varnothing
\iff \mathcal A\subseteq\mathcal B.
$$

从“出门”的圆里任取一点，它都落在“带伞”的圆内，所以带伞的情形包含所有出门的情形。要求为空的是 A 圆在 B 圆外的那一块。交集非空只说明至少有一次带伞出门；即使一次也没出过门，“出门必带伞”仍没有反例。

**必要条件与原因。** 《研讨班 XIV》第四课从蕴含讲到 *ceci ne va pas sans…*。拉康说，原因在何处、以何种方式出现，围绕这个“并非没有”的悬置才隐约显现。蜡烛的有氧燃烧离不开氧气，但蜡烛一直放在空气里，为什么偏偏此刻点着？单凭包含关系回答不了这个问题。

**从“非雄性”能得到“雌性”吗？** 第十六课的板书把两条公式分列左右。右边，拉康在 *Si mâle alors non mâle* 中划去 *non* 的第一个 *n*。对照口述 *ça n’est pas non-mâle*，这道斜杠可以读作外层的“不是”。令 $M$ 表示“它是雄性”，则 $M\Rightarrow\neg(\neg M)$ 在经典逻辑中化为 $M\Rightarrow M$。从头到尾说的都是同一个“它”。把事物分为“雄性”和“非雄性”，并不能把“非雄性”直接叫作“雌性”，更不能推出另一个主体存在。拉康把这一侧称作象征约定，写的是“一个**或**另一个”。

左边是 *pas sans*，对应“一个**与**另一个”。拉康把 *Il n’y a pas de mâle sans femelle*（不存在没有雌性的雄性）归于实在的秩序，明确说它至少在当时并不属于逻辑。若只借上面的模型说明句子的条件结构，$P(x)$ 是“情形 $x$ 中有雄性”，$Q(x)$ 是“同一情形中有雌性”。包含关系发生在**两组情形**之间，不能读成“每个雄性都是雌性”，也推不出每个雄性都有一个与它配对的雌性。

上述情形模型、雨伞和蜡烛是阅读笔记的例子。**笔记用差集找出“有 A 而没有 B”的反例；拉康接着用交集写“一个与另一个”。** 前者看 A 圆落在 B 圆外的部分，后者看两圆重叠的部分。条件句可以写出“离不开”，却不能从一个谓词和它的否定中推出性二项的差异。

《研讨班 X》的“焦虑并非没有对象”（*l’angoisse n’est pas sans objet*）正利用这种间接性。它否定“焦虑纯粹无对象”，却没有把对象a 变成一件能够像普通对象那样指出和占有的东西。《研讨班 XV》第十课再次使用同一公式：分裂主体“并非没有”那个最终被排除、并在分析家所预备的位置上作为其分裂之因的对象。

《研讨班 XV》第十一课闭门研讨中，“第三种否定”这一系统表述出现在雅克·纳西夫的报告，而不是拉康当场直接提出的一段讲授。纳西夫说，拉康把它称作 *pas sans*，并以“没有不带假的真”和“没有女人的男人不存在”为模型，再把它联到自由联想、症状与真理。引用这一说法时应保留报告者层级，不能把整段推导无标记地署名给拉康。

“第三种否定”也不是标准经典逻辑中新增的一种真值算子。普通的“没有 X 不带 Y”仍可用否定、合取和量词表达；纳西夫的命名所要突出的是一种不能被还原为互补类的结构依存关系。中文翻译若直接改成“X 有 Y”，会抹掉 Y 不可被正面占有、却又不能缺席的张力。

## 来源

- [[texts/s10-l-angoisse/original/Leçon-10.md#s10-10-0001|《研讨班 X》第十课 s10-10-0001—s10-10-0004]]（法文；焦虑“并非没有对象”以及对象不可按普通方式指认）
- [[texts/s14-la-logique-du-fantasme/original/Leçon-04.md#s14-04-0140|s14-04-0140]]、[[texts/s14-la-logique-du-fantasme/original/Leçon-04.md#s14-04-0142|s14-04-0142]]、[[texts/s14-la-logique-du-fantasme/original/Leçon-04.md#s14-04-0144|s14-04-0144]]（法文；蕴含、必要条件与原因的出现）
- [[texts/s14-la-logique-du-fantasme/original/Leçon-16.md#s14-16-0098|s14-16-0098]]、[[texts/s14-la-logique-du-fantasme/original/Leçon-16.md#s14-16-0104|s14-16-0104]]、[[texts/s14-la-logique-du-fantasme/original/Leçon-16.md#s14-16-0105|s14-16-0105]]、[[texts/s14-la-logique-du-fantasme/original/Leçon-16.md#s14-16-0106|s14-16-0106]]（法文及板书；重提 *pas sans*、两句口述与划去的 *n*）
- [[texts/s14-la-logique-du-fantasme/original/Leçon-16.md#s14-16-0107|s14-16-0107]]、[[texts/s14-la-logique-du-fantasme/original/Leçon-16.md#s14-16-0108|s14-16-0108]]、[[texts/s14-la-logique-du-fantasme/original/Leçon-16.md#s14-16-0109|s14-16-0109]]（法文及板书；象征约定、性二项的差异、“与”和“或”的对照）
- [[texts/s14-la-logique-du-fantasme/original/Leçon-16.md#s14-16-0110|s14-16-0110]]、[[texts/s14-la-logique-du-fantasme/original/Leçon-16.md#s14-16-0111|s14-16-0111]]（法文及图示；“一个与另一个”的布尔交集）
- [[texts/s15-l-acte-psychanalytique/original/Leçon-10.md#s15-10-0040|《研讨班 XV》第十课 s15-10-0040—s15-10-0041]]（法文；分裂主体并非没有作为其分裂之因的对象）
- [[texts/s15-l-acte-psychanalytique/original/Leçon-11.md#s15-11-0044|《研讨班 XV》第十一课 s15-11-0044]]（法文；标明下文是雅克·纳西夫的报告）
- [[texts/s15-l-acte-psychanalytique/original/Leçon-11.md#s15-11-0085|《研讨班 XV》第十一课 s15-11-0085—s15-11-0088]]（法文；报告中的“第三种否定”、两个模型及其同真理的关系）
- [Stanford Encyclopedia of Philosophy, The Logic of Conditionals](https://plato.stanford.edu/entries/logic-conditionals/)（英文；表 1，实质蕴含只在前件真、后件假时为假）
- [HTW Dresden, Mathematik 1, § 1.3 Quantoren](https://www2.htw-dresden.de/~schwarzenberger/mathe1/content/01_logik/03_quantoren.html)（德文；定理 1.5，否定存在量词与全称量词的转换）
- [Wolfram MathWorld, Set Containment](https://mathworld.wolfram.com/SetContainment.html)（英文；集合包含的逐元素定义）

## 关联

[[知识库/德·摩根律与对称差：否定的集合图.md|德·摩根律与对称差：否定的集合图]]
[[知识库/焦虑并非没有对象：缺失之缺失与客体a.md|焦虑并非没有对象：缺失之缺失与对象a]]
[[知识库/经典逻辑中的量词否定.md|经典逻辑中的量词否定]]
[[知识库/斯多葛逻辑中的若是白昼则有光.md|斯多葛逻辑中的“若是白昼，则有光”]]
[[知识库/言说行为与陈述：主体不能同陈述重合.md|言说行为与陈述：主体不能同陈述重合]]

[[texts/s10-l-angoisse/translation/Leçon-10.md#s10-10-0001|s10-10-0001]]
[[texts/s10-l-angoisse/translation/Leçon-10.md#s10-10-0004|s10-10-0004]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-04.md#s14-04-0140|s14-04-0140]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-04.md#s14-04-0142|s14-04-0142]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-04.md#s14-04-0144|s14-04-0144]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-16.md#s14-16-0098|s14-16-0098]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-16.md#s14-16-0104|s14-16-0104]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-16.md#s14-16-0105|s14-16-0105]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-16.md#s14-16-0106|s14-16-0106]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-16.md#s14-16-0107|s14-16-0107]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-16.md#s14-16-0108|s14-16-0108]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-16.md#s14-16-0109|s14-16-0109]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-16.md#s14-16-0110|s14-16-0110]]
[[texts/s14-la-logique-du-fantasme/translation/Leçon-16.md#s14-16-0111|s14-16-0111]]
[[texts/s15-l-acte-psychanalytique/translation/Leçon-10.md#s15-10-0040|s15-10-0040]]
[[texts/s15-l-acte-psychanalytique/translation/Leçon-10.md#s15-10-0041|s15-10-0041]]
[[texts/s15-l-acte-psychanalytique/translation/Leçon-11.md#s15-11-0044|s15-11-0044]]
[[texts/s15-l-acte-psychanalytique/translation/Leçon-11.md#s15-11-0085|s15-11-0085]]
[[texts/s15-l-acte-psychanalytique/translation/Leçon-11.md#s15-11-0088|s15-11-0088]]
