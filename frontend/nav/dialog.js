  const options = {
    indexKey: "seminars",
    kindLabels: {
      segment: "段落",
      seminar: "研讨班",
      "knowledge-index": "知识库",
      knowledge: "知识卡",
      lesson: "课程",
      glossary: "术语表",
      "notes-index": "阅读笔记",
      note: "笔记",
      home: "首页",
      page: "页面",
    },
    placeholder: "搜索标题、知识卡、课程或段落 ID",
    help: "仅检索页面标题与知识卡标签；段落 ID 直接定位，不加载全文索引。",
    prompt: "输入标题、知识卡、课程编号，或 s14-07-0097 这类段落 ID。",
    noResults: "没有找到标题匹配项。这里不检索正文。",
    status(results) {
      return results[0].direct
        ? "识别为段落 ID，可直接跳转。"
        : "找到 " + results.length + " 个导航结果。";
    },
  };
