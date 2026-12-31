  var edition = {
    wordmark: "LACAN",
    brandTitle: "中文开放翻译计划",
    search: "搜索目录与知识卡",
    searchLabel: "搜索目录、知识卡或段落 ID",
    caption: "研讨班 / 术语 / 阅读笔记",

    context: function (active, parents, isHome) {
      if (isHome) return { label: "JACQUES LACAN · 文本与研读" };
      return { link: parents[parents.length - 1] || active, label: bookTitle };
    },

    formatHeading: function (heading) {
      var title = heading.querySelector("a.header") || heading;
      var lesson = title.textContent.match(/^(Leçon\s+\d+)\s*\|\s*(.+)$/i);
      if (lesson) {
        title.replaceChildren(element("span", "lacan-lesson-number", lesson[1]),
          element("span", "lacan-title-separator", " | "),
          element("span", "lacan-lesson-date", lesson[2]));
      }
    },

    home: function (heading, sidebar) {
      var title = heading.querySelector("a.header") || heading;
      title.textContent = bookTitle;
      var introduction = heading.nextElementSibling;
      if (introduction && introduction.textContent.trim() === bookTitle) {
        introduction.classList.add("lacan-home-subtitle");
      }
      if (introduction && introduction.classList.contains("lacan-home-subtitle")) {
        introduction = introduction.nextElementSibling;
      }
      var links = Array.from(sidebar.querySelectorAll("a[href]"));
      var seminar = links.find(function (link) { return /^S1[：:]/.test(link.textContent); });
      var knowledge = links.find(function (link) { return link.textContent.trim() === "知识库"; });
      return {
        introduction: introduction,
        links: [
          [seminar && seminar.href, "阅读研讨班 I"],
          [knowledge && knowledge.href, "浏览知识库"],
        ],
      };
    },
  };
