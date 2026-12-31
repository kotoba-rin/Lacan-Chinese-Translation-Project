  const KIND_PRIORITY = {
    segment: 0,
    seminar: 1,
    "knowledge-index": 2,
    knowledge: 3,
    lesson: 4,
    glossary: 5,
    "notes-index": 6,
    note: 7,
    home: 8,
    page: 9,
  };

  const catalogue = {
    extraApi: { canonicalLessonKey, directSegmentResult },
    globalInNode: true,
    compareTies(left, right) {
      const priority = entry => KIND_PRIORITY[entry.kind] === undefined ? 99 : KIND_PRIORITY[entry.kind];
      return priority(left) - priority(right) || String(left.title).localeCompare(String(right.title), "zh-CN");
    },
  };

  function canonicalSegmentId(value) {
    var clean = canonicalKey(value).replace(/\s+/g, "");
    var match = /^s(\d+[a-z]?)-(\d+)-(\d+)$/.exec(clean);
    if (!match) return "";
    return "s" + match[1] + "-" + match[2].padStart(2, "0") + "-" + match[3].padStart(4, "0");
  }

  function canonicalLessonKey(value) {
    var clean = canonicalKey(value);
    var match = /^s(\d+[a-z]?)\s*-\s*(\d+)$/.exec(clean) ||
      /^s(\d+[a-z]?)\s*第\s*(\d+)\s*课$/.exec(clean);
    if (!match) return "";
    return "s" + match[1] + "-" + match[2].padStart(2, "0");
  }

  function directSegmentResult(index, query) {
    var segmentId = canonicalSegmentId(query);
    if (!segmentId) return null;

    var parts = segmentId.split("-");
    var seminarCode = parts[0];
    var lesson = parts[1];
    var slug = index && index.seminars && index.seminars[seminarCode];
    if (!slug) return null;

    return {
      title: "段落 " + segmentId,
      href: slug + "/Leçon-" + lesson + ".html#" + segmentId,
      kind: "segment",
      context: "直接定位到第 " + lesson + " 课",
      aliases: [],
      tags: [],
      direct: true,
    };
  }

  function scoreMatch(entry, normalizedQuery, { title, aliases, tags, context }) {
    var score = 10;
    if (title === normalizedQuery) score += 220;
    else if (title.startsWith(normalizedQuery)) score += 150;
    else if (title.includes(normalizedQuery)) score += 120;

    aliases.forEach(function (alias) {
      if (alias === normalizedQuery) score = Math.max(score, 110);
      else if (alias.includes(normalizedQuery)) score = Math.max(score, 75);
    });
    tags.forEach(function (tag) {
      if (tag === normalizedQuery) score = Math.max(score, 70);
      else if (tag.includes(normalizedQuery)) score = Math.max(score, 55);
    });
    if (context === normalizedQuery) score = Math.max(score, 50);
    else if (context.includes(normalizedQuery)) score = Math.max(score, 35);

    return score;
  }

  function searchEntries(index, query, limit) {
    var direct = directSegmentResult(index, query);
    if (direct) return [direct];

    var lessonKey = canonicalLessonKey(query);
    if (lessonKey) {
      var normalizedLessonKey = normalize(lessonKey);
      var lessonMatches = ((index && index.entries) || []).filter(function (entry) {
        return entry.kind === "lesson" && normalizedList(entry.aliases).includes(normalizedLessonKey);
      });
      if (lessonMatches.length) {
        return lessonMatches.slice(0, Math.max(1, Number(limit) || 20));
      }
    }

    return rankedEntries((index && index.entries) || [], query, Math.max(1, Number(limit) || 20));
  }
