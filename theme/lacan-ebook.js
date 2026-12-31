(function () {
  "use strict";

  function read(key, fallback) {
    try { return localStorage.getItem(key); } catch (error) { return fallback || null; }
  }

  function save(key, value) {
    try { localStorage.setItem(key, value); } catch (error) { /* Session only. */ }
  }

  // Pair the printed labels within their paragraph. Repeated [注] follow
  // reading order, whereas numbered notes can share a single quotation.
  function linkTranslationNotes(main) {
    var groups = new Map();
    var markers = [];
    var pattern = /[\[【〔［](原文注|译注|注)(\d*)[\]】〕］]|原文注(\d+)(?=：)/g;
    var walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      if (!node.data.includes("注")) continue;
      var parent = node.parentElement;
      if (!parent.closest(".translation-block, div.note-block") ||
          parent.closest("a:not(.header), code, pre, script, .original-block, .commentary-block")) continue;
      var owner = parent.closest("[data-note-for], .parallel-paragraph");
      if (!owner) continue;
      var quote = parent.closest("blockquote");
      var definition = parent.closest("div.note-block") ||
        (quote && /^\s*\[注\]/.test(quote.textContent));
      for (var match of node.data.matchAll(pattern)) {
        // 〔原文注N〕 can be collected after several paragraphs of an appendix.
        var key = (owner.dataset.noteFor || owner.id) + (match[1] === "译注" ? "-tr" : "-n") + match[2];
        if (match[1] === "原文注" || match[3]) key = "src-" + (match[3] || match[2]);
        if (!groups.has(key)) groups.set(key, { refs: 0, notes: 0 });
        var group = groups.get(key);
        var back = !!(definition || match[3]);
        var index = back ? ++group.notes : ++group.refs;
        markers.push({ node, match, group, back, suffix: key + "-" + index });
      }
    }

    // Work backwards so splitting a text node preserves earlier offsets,
    // including adjacent markers such as [注1][注].
    markers.reverse().forEach(function (marker) {
      var { node, match, group, back, suffix } = marker;
      if (group.refs !== group.notes) return;
      var link = document.createElement("a");
      link.className = back ? "note-backref" : "note-ref";
      link.id = (back ? "note-" : "ref-") + suffix;
      link.href = (back ? "#ref-" : "#note-") + suffix;
      link.title = back ? "返回正文注号" : "查看注释";
      var text = node.splitText(match.index);
      text.splitText(match[0].length);
      text.replaceWith(link);
      link.append(text);
      // mdBook makes the whole heading a permalink. Keep the label outside
      // that link, while preserving the heading ID and surrounding markup.
      var header = link.closest("a.header");
      if (header) {
        var tail = document.createRange();
        tail.selectNodeContents(header);
        tail.setStartAfter(link);
        var rest = header.cloneNode(false);
        rest.append(tail.extractContents());
        header.after(link);
        if (rest.textContent) link.after(rest);
      }
    });
  }

  function setup() {
    var root = document.documentElement;
    var main = document.querySelector("#mdbook-content main");
    var menu = document.getElementById("mdbook-menu-bar");
    if (!main || !menu || /\/print\.html$/.test(location.pathname)) return;
    linkTranslationNotes(main);

    var toggle = document.createElement("button");
    toggle.className = "icon-button lacan-ebook-toggle";
    toggle.type = "button";
    toggle.textContent = "电子书模式";
    var enterTitle = "电子书模式 · 轻点正文中间显示或隐藏导航";
    toggle.title = enterTitle;
    toggle.setAttribute("aria-pressed", "false");
    var settings = document.createElement("div");
    settings.className = "lacan-ebook-settings";
    settings.innerHTML =
      '<button type="button" class="icon-button lacan-settings-toggle" aria-expanded="false" ' +
        'aria-controls="lacan-ebook-options">设置</button>' +
      '<div id="lacan-ebook-options" role="group" aria-label="阅读设置" hidden>' +
        '<div class="lacan-ebook-fonts">字号' +
          '<button type="button" aria-label="减小字号">A−</button>' +
          '<output aria-label="当前字号"></output>' +
          '<button type="button" aria-label="增大字号">A+</button>' +
        '</div>' +
        '<fieldset><legend>阅读方式</legend>' +
          '<label><input type="radio" name="lacan-flow" value="pages"><span>左右换页</span></label>' +
          '<label><input type="radio" name="lacan-flow" value="scroll"><span>上下滑动</span></label>' +
        '</fieldset>' +
        '<div class="lacan-reading-actions">' +
          '<button type="button" class="lacan-refresh" aria-describedby="lacan-refresh-hint">更新本页内容</button>' +
          '<div id="lacan-refresh-hint">重新加载本页，保留阅读进度。</div>' +
          '<button type="button" class="lacan-clear-progress" aria-describedby="lacan-progress-hint">清除全书阅读进度</button>' +
          '<div id="lacan-progress-hint" role="status">仅清除本浏览器的进度，保留设置。</div>' +
        '</div>' +
      '</div>';
    var settingsToggle = settings.querySelector("button");
    var options = settings.querySelector("#lacan-ebook-options");
    // Move the existing checkboxes with their article-specific handlers and state.
    var displayOptions = menu.querySelector(".lacan-toggle-group");
    if (displayOptions) {
      displayOptions.setAttribute("role", "group");
      options.prepend(displayOptions);
    }
    // History traversal can restore stale form values after DOMContentLoaded.
    // The controls must reflect the reader's preferences, not the history entry.
    options.querySelectorAll("input").forEach(function (control) {
      control.autocomplete = "off";
    });
    var fonts = options.querySelector(".lacan-ebook-fonts");
    var sizeLabel = fonts.querySelector("output");
    var pagesChoice = options.querySelector('[value="pages"]');
    var scrollChoice = options.querySelector('[value="scroll"]');
    var progressHint = options.querySelector("#lacan-progress-hint");
    var defaultHint = progressHint.textContent;
    var right = menu.querySelector(".right-buttons");
    menu.insertBefore(settings, right);
    menu.insertBefore(toggle, right);

    var bar = document.createElement("nav");
    bar.className = "lacan-ebook-pages";
    bar.setAttribute("aria-label", "电子书模式导航");
    bar.innerHTML =
      '<button type="button"></button>' +
      '<form><input type="number" min="1" inputmode="numeric" aria-label="跳至页码"> / ' +
      '<span></span></form><output aria-label="本篇阅读进度" hidden></output>' +
      '<button type="button"></button>';
    menu.parentNode.appendChild(bar);
    var prev = bar.firstChild;
    var next = bar.lastChild;
    var input = bar.querySelector("input");
    var count = bar.querySelector("span");
    var progress = bar.querySelector("output");
    var previousChapter = document.querySelector(".nav-wrapper .previous");
    var nextChapter = document.querySelector(".nav-wrapper .next");
    var title = menu.querySelector(".menu-title");
    var bookTitle = title.textContent;
    var heading = main.querySelector("h1");
    var chapterHelp = document.querySelector("#mdbook-help-popup p");
    var pageHelp = document.createElement("p");
    pageHelp.textContent = "轻点正文中间或按 Esc 显示或隐藏导航。按 ← / → 或 Page Up / Page Down 翻页，按 Home / End 到达篇首或篇末。";
    var sidebar = document.getElementById("mdbook-sidebar-toggle-anchor");
    var toc = document.getElementById("mdbook-sidebar");
    var sidebarWasOpen;
    var canPaginate = !!(window.CSS && CSS.supports && CSS.supports("column-fill", "auto"));
    pagesChoice.disabled = !canPaginate;
    function restoreFlowChoice() {
      var flow = read("lacan-ebook-flow", scrollChoice.checked ? "scroll" : "pages");
      pagesChoice.checked = canPaginate && flow !== "scroll";
      scrollChoice.checked = !pagesChoice.checked;
    }
    restoreFlowChoice();
    var enabled = false;
    var paged = false;
    var size = Number(read("lacan-ebook-size")) || 20;
    var page = 0;
    var total = 1;
    var step = 1;
    // Keep existing e-book bookmarks. Neither query strings nor fragments
    // change the article, and other readers may share this origin.
    var positionPrefix = "lacan-ebook-position:";
    var rootPath = typeof path_to_root === "string" ? path_to_root : "";
    var bookPrefix = positionPrefix + new URL(rootPath || ".", location.href).pathname;
    var positionKey = positionPrefix + location.pathname.replace(/\/$/, "/index.html");
    var position = { page: 0 };
    var cardSelector = ".knowledge-card-links a[href]";
    var initialScroll;
    var pending = false;
    var scrollTimer;
    var lastScrollY = 0;

    // The URL may still point to the paragraph where this visit began.
    // Keep the departure point on this history entry, independent of other tabs.
    function setCardReturn(mark) {
      try {
        var state = Object.assign({}, history.state);
        if (mark) state.lacanCardReturn = mark;
        else delete state.lacanCardReturn;
        history.replaceState(state, "");
      } catch (error) { /* Native link navigation still works. */ }
    }

    function savePosition(mark, leaving) {
      save(positionKey, JSON.stringify(mark));
      // Keep repeated Back/Forward visits current. During pagehide WebKit
      // can already expose the destination's state, which belongs to another page.
      if (!leaving && history.state && history.state.lacanCardReturn) setCardReturn(mark);
    }

    // Only movement should save a new position. Leaving an idle tab, resizing
    // or repaginating after clearing progress must not recreate a bookmark.
    function resetScrollTracking() {
      clearTimeout(scrollTimer);
      lastScrollY = window.scrollY;
    }

    function clearProgress() {
      resetScrollTracking();
      if (history.state && history.state.lacanCardReturn) setCardReturn(null);
      try {
        Object.keys(localStorage).forEach(function (key) {
          if (key.startsWith(bookPrefix)) localStorage.removeItem(key);
        });
        progressHint.textContent = "已清除全书阅读进度。继续阅读时会重新记录。";
      } catch (error) {
        progressHint.textContent = "无法清除阅读进度，请检查浏览器的本地存储权限。";
      }
    }

    window.addEventListener("storage", function (event) {
      if (event.key === positionKey && event.newValue === null) resetScrollTracking();
    });

    // Use the existing paragraph ids, including merged paragraphs. Other pages
    // can use their headings, paragraphs and table rows as local landmarks.
    var blocks = main.querySelector(".parallel-text")
      ? main.querySelectorAll(".parallel-paragraph, .original-notes, .footnote-definition > li")
      : main.querySelectorAll("h1, h2, h3, p, tr, pre, li");

    function pageOf(rect) {
      return Math.floor((rect.left - main.getBoundingClientRect().left + main.scrollLeft + 1) / step);
    }

    // Find the first block that continues onto this page without measuring
    // every paragraph of a long seminar on each turn.
    function bookmark() {
      if (paged ? page === 0 : window.scrollY < 1) return { page: 0 };
      var low = 0;
      var high = blocks.length;
      var edge = paged ? main.getBoundingClientRect().left : readingTop();
      while (low < high) {
        var mid = Math.floor((low + high) / 2);
        // A hidden note has no coordinates. Compare the preceding visible
        // block before discarding the left half, which may contain our page.
        var probe = mid;
        while (probe > low && !blocks[probe].getClientRects().length) probe--;
        var rect = blocks[probe].getBoundingClientRect();
        var before = paged ? rect.right <= edge : rect.bottom <= edge;
        if (before || !rect.height) low = mid + 1;
        else high = probe;
      }
      var block = blocks[low];
      if (!block) return paged ? { page: page } : { scrollY: window.scrollY };
      var mark = positionInBlock(block);
      mark.index = low;
      return mark;
    }

    function positionInBlock(block) {
      var bounds = block.getBoundingClientRect();
      var mark = { id: block.id };
      if (paged) {
        mark.page = page;
        mark.offset = Math.max(0, page - pageOf(bounds));
        // A long paragraph may cover several columns. Keep the fraction
        // already read for the corresponding position in a scrolling view.
        var parts = block.getClientRects();
        var height = 0;
        var above = 0;
        for (var i = 0; i < parts.length; i++) {
          height += parts[i].height;
          if (i < mark.offset) above = height;
        }
        mark.fraction = height ? above / height : 0;
      } else {
        var edge = readingTop();
        mark.fraction = Math.max(0, (edge - bounds.top) / bounds.height);
        if (bounds.top > edge) mark.gap = bounds.top - edge;
      }
      return mark;
    }

    function landmark(mark) {
      var block = (mark.id && document.getElementById(mark.id)) || blocks[mark.index];
      if (!block || block.getClientRects().length) return block;
      // Parallel texts can repeat a fragment ID or qualify it by language.
      // Prefer the corresponding visible anchor within this paragraph.
      var section = block.closest(".parallel-paragraph, .original-notes") || block;
      if (block !== section && block.id) {
        var id = block.id.replace(/^(orig|zh)-/, "");
        var counterpart = Array.prototype.find.call(section.querySelectorAll("[id]"), function (node) {
          return node.id.replace(/^(orig|zh)-/, "") === id && node.getClientRects().length;
        });
        if (counterpart) return counterpart;
        // mdBook's French footnotes have their own IDs. When the original
        // is hidden, match the printed number in this translation only.
        var number = block.classList.contains("footnote-reference") ? block.textContent : block.dataset.footnote;
        if (number) {
          var ref = Array.prototype.find.call(section.querySelectorAll(".translation-block .note-ref"), function (node) {
            return node.textContent === "[注" + number + "]" && node.getClientRects().length;
          });
          if (ref) return ref;
        }
        // The folded summary may be alone at the foot of a column.
        var text = section.querySelector(block.closest(".translation-block") ? ".original-paragraph" : ".translation-block");
        if (text && text.getClientRects().length) return text;
      }
      // Fall back to the paragraph, the following text or the last visible block.
      var index = Array.prototype.indexOf.call(blocks, section);
      if (index < 0) return null;
      for (var i = index; i < blocks.length; i++) {
        if (blocks[i].getClientRects().length) return blocks[i];
      }
      for (var j = index - 1; j >= 0; j--) {
        if (blocks[j].getClientRects().length) return blocks[j];
      }
      return null;
    }

    // The overlay never changes the reading area, even when it covers a line.
    function readingTop() {
      return enabled ? 8 : menu.offsetHeight + 24;
    }

    function updateProgress() {
      if (paged || !root.classList.contains("lacan-ebook-controls")) return;
      var range = document.documentElement.scrollHeight - window.innerHeight;
      var percent = range > 0 ? Math.round(100 * window.scrollY / range) : 100;
      progress.textContent = Math.max(0, Math.min(100, percent)) + "%";
    }

    function trackInitialScroll(mark) {
      if (paged || !mark || !mark.id) return;
      initialScroll = mark;
      // Let our reflow handler anchor the paragraph through font and image loads.
      main.style.overflowAnchor = "none";
    }

    function stopRestoring() {
      if (!initialScroll) return;
      initialScroll = null;
      main.style.removeProperty("overflow-anchor");
    }

    // A cached document can be restored more than once.
    ["pointerdown", "touchstart", "wheel", "keydown", "hashchange"].forEach(function (type) {
      window.addEventListener(type, stopRestoring, { passive: true });
    });

    function rememberScroll(leaving) {
      if (paged || window.scrollY === lastScrollY || window.matchMedia("print").matches) return;
      if (initialScroll && document.readyState !== "complete") return;
      if (initialScroll) stopRestoring();
      lastScrollY = window.scrollY;
      var mark = bookmark();
      savePosition(mark, leaving);
      if (enabled) updateProgress();
      return mark;
    }

    // Flush pending movement before changing the layout, then keep the
    // same landmark without treating the resulting scroll as new reading.
    function positionBeforeReflow() {
      if (paged) return position;
      return rememberScroll() || bookmark();
    }

    // A paragraph can span several screens, and the same card can appear
    // under different paragraphs. Resolve the link only inside its source.
    function cardLink(block, mark) {
      if (!block || !mark.cardHref) return null;
      return Array.prototype.find.call(block.querySelectorAll(cardSelector), function (link) {
        return link.getAttribute("href") === mark.cardHref && link.getClientRects().length;
      });
    }

    function restoreScroll(mark) {
      var block = landmark(mark);
      var link = cardLink(block, mark);
      if (link) {
        // Mobile browser bars may have opened since the tap.
        var box = link.getBoundingClientRect();
        var top = Math.min(mark.cardTop, window.innerHeight - box.height - 8);
        // A fractional target can settle a pixel later on iOS and look
        // like new reading progress, replacing the saved card with another paragraph.
        window.scrollTo(0, Math.round(window.scrollY + box.top - Math.max(readingTop(), top)));
      } else if (!block || !main.contains(block)) {
        window.scrollTo(0, Number(mark.scrollY) || 0);
      } else {
        var rect = block.getBoundingClientRect();
        // A change of orientation while reading a card can put the saved
        // paragraph entirely below the new viewport.
        var gap = mark.gap || 0;
        if (gap + readingTop() >= window.innerHeight) gap = 0;
        var offset = rect.height * (mark.fraction || 0) - gap;
        window.scrollBy(0, rect.top + offset - readingTop());
      }
      resetScrollTracking();
      updateProgress();
    }

    function updateNavigation() {
      var hasPrevPage = paged && page > 0;
      var hasNextPage = paged && page < total - 1;
      prev.textContent = hasPrevPage ? "上一页" : "上一篇";
      next.textContent = hasNextPage ? "下一页" : "下一篇";
      prev.disabled = !hasPrevPage && !previousChapter;
      next.disabled = !hasNextPage && !nextChapter;
      prev.setAttribute("aria-label", prev.textContent);
      next.setAttribute("aria-label", next.textContent);
      prev.setAttribute("aria-keyshortcuts", hasPrevPage ? "ArrowLeft PageUp" : "");
      next.setAttribute("aria-keyshortcuts", hasNextPage ? "ArrowRight PageDown" : "");
    }

    function showPage(number, mark) {
      page = Math.max(0, Math.min(total - 1, Math.round(number)));
      main.scrollLeft = page * step;
      if (document.activeElement !== input) input.value = page + 1;
      input.max = total;
      count.textContent = total;
      updateNavigation();
      // Keep the requested landmark through successive image/font/MathJax
      // reflows, even if the previous paragraph now shares the same page.
      position = mark || bookmark();
      if (!mark) savePosition(position);
    }

    function layout(mark) {
      if (!paged || !main.clientWidth || window.matchMedia("print").matches) return;
      var gap = parseFloat(getComputedStyle(main).columnGap) || 0;
      step = main.getBoundingClientRect().width + gap;
      total = Math.max(1, Math.round((main.scrollWidth + gap) / step));
      var block = landmark(mark);
      var link = cardLink(block, mark);
      if (link) {
        showPage(pageOf(link.getClientRects()[0]), mark);
        return;
      }
      if (!block || !main.contains(block)) {
        showPage(Number(mark.page) || 0, mark);
        return;
      }
      var rects = block.getClientRects();
      var first = rects.length ? pageOf(rects[0]) : 0;
      var last = rects.length ? pageOf(rects[rects.length - 1]) : first;
      var offset = Number(mark.offset) || 0;
      if (mark.offset === undefined && mark.fraction && rects.length > 1) {
        var height = 0;
        for (var i = 0; i < rects.length; i++) height += rects[i].height;
        var remaining = height * mark.fraction;
        while (offset < rects.length - 1 && remaining >= rects[offset].height) {
          remaining -= rects[offset++].height;
        }
      }
      showPage(Math.min(first + offset, last), mark);
    }

    function reflow() {
      if ((!enabled && !initialScroll) || pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        if (paged) layout(position);
        else if (initialScroll && window.scrollY === lastScrollY) restoreScroll(initialScroll);
        else updateProgress();
      });
    }

    function target() {
      // The fragment may not yet match :target at DOMContentLoaded.
      var id;
      try { id = decodeURIComponent(location.hash.slice(1)); } catch (error) { return null; }
      var node = id && document.getElementById(id);
      if (!node || !main.contains(node)) return null;
      if (node.classList.contains("paragraph-anchor-alias")) node = node.parentNode;
      return { id: node.id };
    }

    // An explicit note link can reveal its destination without changing the
    // saved visibility of other notes. A normal paragraph link stays unchanged.
    var preview;
    function prepareNote(mark) {
      if (preview) preview.classList.remove("note-preview");
      var node = mark && document.getElementById(mark.id);
      if (!node || !node.matches(".note-ref, .note-backref, .footnote-reference, .footnote-definition > li")) return;
      if (enabled) setControls(false);
      preview = root.classList.contains("hide-notes") && node.closest(".note-block");
      if (preview) preview.classList.add("note-preview");
    }

    function setSize(value) {
      size = Math.max(16, Math.min(32, value));
      main.style.setProperty("--ebook-size", size + "px");
      sizeLabel.textContent = size + " px";
      fonts.firstElementChild.disabled = size === 16;
      fonts.lastElementChild.disabled = size === 32;
    }

    // Temporarily fold the native sidebar without persisting a change to
    // mdbook-sidebar. Its own toggle remains available in the book.
    function setSidebar(open) {
      sidebar.checked = open;
      root.classList.toggle("sidebar-visible", open);
      document.getElementById("mdbook-sidebar-toggle").setAttribute("aria-expanded", String(open));
      toc.setAttribute("aria-hidden", String(!open));
      toc.style.display = open ? "" : "none";
      if (open) {
        Array.prototype.forEach.call(toc.querySelectorAll("a"), function (link) { link.tabIndex = 0; });
      }
    }

    sidebar.addEventListener("change", function (event) {
      if (!enabled) return;
      event.stopImmediatePropagation();
      setSidebar(sidebar.checked);
      reflow();
    }, true);

    function applyFlow(mark) {
      paged = enabled && pagesChoice.checked;
      root.classList.toggle("lacan-ebook", paged);
      input.form.hidden = !paged;
      progress.hidden = paged;
      if (chapterHelp) {
        if (paged) chapterHelp.replaceWith(pageHelp);
        else pageHelp.replaceWith(chapterHelp);
      }
      if (paged) {
        window.scrollTo(0, 0);
        layout(mark);
      } else {
        updateNavigation();
        main.scrollLeft = 0;
        restoreScroll(mark);
      }
    }

    function setMode(on, initialMark) {
      var mark = initialMark || positionBeforeReflow();
      if (!on) {
        setControls(false);
        setSidebar(sidebarWasOpen);
        // Commit the restored width before mdBook re-enables its animation.
        // A moving sidebar would shift the paragraph after restoring scroll.
        main.getBoundingClientRect();
      }
      enabled = on;
      root.classList.toggle("lacan-ink", enabled);
      toggle.setAttribute("aria-pressed", String(enabled));
      toggle.textContent = enabled ? "退出电子书模式" : "电子书模式";
      toggle.title = enabled ? "退出电子书模式" : enterTitle;
      title.textContent = enabled && heading ? heading.textContent.trim() : bookTitle;
      if (enabled) {
        setSize(size);
        sidebarWasOpen = sidebar.checked;
        setSidebar(false);
      }
      applyFlow(mark);
    }

    toggle.addEventListener("click", function () {
      setMode(!enabled);
      save("lacan-ebook", String(enabled));
    });

    function setOptions(open) {
      settingsToggle.setAttribute("aria-expanded", String(open));
      options.hidden = !open;
      if (open) progressHint.textContent = defaultHint;
    }
    function setControls(open) {
      root.classList.toggle("lacan-ebook-controls", open);
      if (open) updateProgress();
      else {
        setOptions(false);
        if (sidebar.checked) setSidebar(false);
      }
    }
    settingsToggle.addEventListener("click", function () { setOptions(options.hidden); });
    options.querySelector(".lacan-clear-progress").addEventListener("click", clearProgress);
    options.querySelector(".lacan-refresh").addEventListener("click", function () {
      rememberScroll();
      // The reader may have moved on since following a paragraph link.
      if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
      location.reload();
    });
    document.addEventListener("click", function (event) {
      if (!options.hidden && !settings.contains(event.target)) setOptions(false);
    });
    fonts.addEventListener("click", function (event) {
      if (event.target.tagName !== "BUTTON") return;
      var mark = positionBeforeReflow();
      setSize(size + (event.target === fonts.firstElementChild ? -2 : 2));
      save("lacan-ebook-size", size);
      if (paged) layout(mark);
      else restoreScroll(mark);
    });
    prev.addEventListener("click", function () {
      if ((!paged || page === 0) && previousChapter) previousChapter.click();
      else showPage(page - 1);
    });
    next.addEventListener("click", function () {
      if ((!paged || page === total - 1) && nextChapter) nextChapter.click();
      else showPage(page + 1);
    });
    input.addEventListener("focus", function () { input.select(); });
    input.form.addEventListener("submit", function (event) {
      event.preventDefault();
      showPage((Number(input.value) || page + 1) - 1);
      input.blur();
    });
    input.addEventListener("blur", function () { input.value = page + 1; });

    window.addEventListener("scroll", function () {
      if (paged) return;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(rememberScroll, 150);
    }, { passive: true });
    var cachedPosition;
    window.addEventListener("pagehide", function (event) {
      rememberScroll(true);
      if (event.persisted) cachedPosition = paged ? position : bookmark();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) rememberScroll(true);
    });

    main.addEventListener("click", function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey) return;
      var link = event.target.closest(cardSelector);
      if (!link || (link.target && link.target !== "_self")) return;
      var section = link.closest(".parallel-paragraph");
      if (!section) return;
      rememberScroll();
      var mark = positionInBlock(section);
      mark.cardHref = link.getAttribute("href");
      mark.cardTop = link.getBoundingClientRect().top;
      setCardReturn(mark);
    });

    // WebKit can resume the cached document at the top with manual scroll
    // restoration. DOMContentLoaded and load do not run on that path.
    window.addEventListener("pageshow", function (event) {
      if (!event.persisted) return;
      var mark = (history.state && history.state.lacanCardReturn) || cachedPosition ||
        (paged ? position : bookmark());
      // Settings may have changed in the chapter we just left. Restore the
      // latest choices before locating the saved link in the new layout.
      var mode = read("lacan-ebook");
      var on = mode === null ? enabled : mode === "true";
      restoreFlowChoice();
      size = Number(read("lacan-ebook-size")) || size;
      if (on !== enabled) setMode(on, mark);
      else {
        if (enabled) setSize(size);
        applyFlow(mark);
      }
      trackInitialScroll(mark);
    });

    // Focus, browser find and fragment links can scroll an overflow:hidden
    // element independently of our controls. Realign it to a complete column.
    main.addEventListener("scroll", function () {
      if (!paged || pending || window.matchMedia("print").matches ||
          Math.abs(main.scrollLeft - page * step) < 1) return;
      showPage(main.scrollLeft / step);
    });

    // mdBook handles arrows on document without checking defaultPrevented.
    // Keep them local to the reader, even when editing a search or page number.
    document.addEventListener("keydown", function (event) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      var key = event.key;
      if (key === "Escape" && !options.hidden) {
        setOptions(false);
        settingsToggle.focus({ preventScroll: true });
        event.preventDefault();
        return;
      }
      if (!enabled) return;
      var editing = event.isComposing || event.target.isContentEditable ||
        event.target.closest("input, textarea, select, #mdbook-sidebar, .lacan-tool-panel-content, .MathJax");
      if ((key === "ArrowLeft" || key === "ArrowRight") &&
          (paged || editing || !options.hidden)) event.stopPropagation();
      if (root.classList.contains("lacan-nav-open") ||
          document.getElementById("mdbook-help-container").style.display === "flex") return;
      if (key === "Tab") setControls(true);
      if (editing) return;
      if (key === "Escape") {
        setControls(!root.classList.contains("lacan-ebook-controls"));
        return;
      }
      if (key === "/") setOptions(false);
      if (!paged || !options.hidden) return;
      if (key === "PageDown" || key === "ArrowRight") showPage(page + 1);
      else if (key === "PageUp" || key === "ArrowLeft") showPage(page - 1);
      else if (key === "Home") showPage(0);
      else if (key === "End") showPage(total - 1);
      else return;
      event.preventDefault();
    }, true);

    var content = main.parentNode;
    function interactive(node) {
      return node.closest("a, button, input, label, summary, textarea, select, [contenteditable], .MathJax, .MathJax_Display");
    }
    function canTurn(node) {
      return paged && options.hidden && !sidebar.checked && !node.closest("img, pre, table") &&
        !root.classList.contains("lacan-share-mode") &&
        !menu.querySelector('.lacan-tool-panel-toggle[aria-expanded="true"]');
    }
    content.addEventListener("click", function (event) {
      if (!enabled || event.defaultPrevented || event.detail > 1 ||
          event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
          interactive(event.target) || !window.getSelection().isCollapsed) return;
      var box = main.getBoundingClientRect();
      var x = (event.clientX - box.left) / box.width;
      if (x >= 0.25 && x <= 0.75) {
        setControls(!root.classList.contains("lacan-ebook-controls"));
      } else if (canTurn(event.target)) {
        showPage(page + (x < 0.25 ? -1 : 1));
      }
    });

    // Let the browser handle vertical scrolling, selection and pinch zoom.
    // Keep horizontal swipes away from mdBook's sidebar gesture.
    var swipe;
    content.addEventListener("touchstart", function (event) {
      swipe = event.touches.length === 1 && canTurn(event.target) && !interactive(event.target)
        ? event.touches[0] : null;
    }, { passive: true });
    content.addEventListener("touchmove", function (event) {
      if (enabled) event.stopPropagation();
    }, { passive: true });
    content.addEventListener("touchcancel", function () { swipe = null; });
    content.addEventListener("touchend", function (event) {
      var start = swipe;
      swipe = null;
      if (!start || !paged || event.touches.length || !window.getSelection().isCollapsed ||
          (window.visualViewport && window.visualViewport.scale > 1)) return;
      var dx = event.changedTouches[0].clientX - start.clientX;
      var dy = event.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
        showPage(page + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });

    menu.addEventListener("click", function (event) {
      if (!root.classList.contains("lacan-ink")) return;
      if (event.target.closest(".menu-title, .lacan-back-to-top")) {
        event.stopPropagation();
        setOptions(false);
        if (paged) showPage(0);
        else window.scrollTo(0, 0);
      } else if (event.target.closest(".lacan-share-toggle, .lacan-share-clear")) {
        reflow();
      }
    }, true);
    document.addEventListener("change", function (event) {
      if (event.target.matches('[data-lacan-toggle="notes"]')) prepareNote(null);
      if (event.target === pagesChoice || event.target === scrollChoice) {
        save("lacan-ebook-flow", event.target.value);
        applyFlow(positionBeforeReflow());
      } else if (event.target !== input) {
        reflow();
      }
    });
    // Browsers open a closed <details> before hashchange, even on Forward.
    // While a source is folded, keep its fragment IDs on hidden siblings so
    // ordinary links and history still work and landmark() can find the translation.
    var folded = new WeakMap();
    function updateSourceAnchors(source) {
      if (source.open) {
        if (!folded.has(source)) return;
        folded.get(source).forEach(function (entry) {
          entry.alias.remove();
          entry.node.id = entry.alias.id;
        });
        folded.delete(source);
        return;
      }
      var anchors = source.querySelectorAll("a[id], .anchor[id], .footnote-reference[id], :is(h1,h2,h3,h4,h5,h6)[id]");
      folded.set(source, Array.from(anchors, function (node) {
        var alias = document.createElement("span");
        alias.hidden = true;
        alias.id = node.id;
        if (node.classList.contains("footnote-reference")) alias.dataset.footnote = node.textContent;
        node.removeAttribute("id");
        source.before(alias);
        return { node: node, alias: alias };
      }));
    }
    main.addEventListener("toggle", function (event) {
      if (event.target.matches("details.original-block")) updateSourceAnchors(event.target);
      reflow();
    }, true);
    main.addEventListener("load", reflow, true);
    window.addEventListener("resize", reflow);
    function followLink() {
      var mark = target();
      prepareNote(mark);
      if (window.LacanNavigationSearch) window.LacanNavigationSearch.close();
      // Manual history restoration also applies to ordinary reading.
      if (!enabled && !mark) return;
      if (!mark) mark = { page: 0 };
      savePosition(mark);
      if (paged) layout(mark);
      else {
        restoreScroll(mark);
        trackInitialScroll(mark);
      }
    }
    window.addEventListener("hashchange", followLink);
    document.addEventListener("click", function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey) return;
      var link = event.target.closest("a[href]");
      if (!link || !link.hash || link.href !== location.href || link.hasAttribute("download") ||
          (link.target && link.target !== "_self") || !target()) return;
      event.preventDefault();
      followLink();
    });
    window.addEventListener("load", function () {
      // Native fragment scrolling can continue until the page finishes loading.
      if (initialScroll) resetScrollTracking();
      reflow();
      if (window.MathJax && window.MathJax.Hub) window.MathJax.Hub.Queue(reflow);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(reflow);
    if (window.ResizeObserver) new ResizeObserver(reflow).observe(main);
    var saved;
    try {
      var stored = localStorage.getItem(positionKey);
      // Older e-book builds treated directory URLs and index.html separately.
      if (!stored && positionKey.endsWith("/index.html")) {
        stored = localStorage.getItem(positionKey.replace(/index\.html$/, ""));
      }
      saved = JSON.parse(stored);
      // Browser pixel restoration would override paragraph anchors after an
      // update, and would bring back an old position on reload after clearing.
      if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    } catch (error) { /* Storage unavailable or invalid bookmark. */ }
    var navigation = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    var returning = (!navigation || navigation.type === "back_forward") &&
      history.state && history.state.lacanCardReturn;
    var linked = !returning && target();
    var ink = root.classList.contains("lacan-ink");
    var start = returning || linked || ((!location.hash || ink) && saved);
    if (linked) {
      prepareNote(linked);
      savePosition(linked);
    }
    if (ink) setMode(true, start || { page: 0 });
    else if (start) restoreScroll(start);

    trackInitialScroll(start);
  }

  document.addEventListener("DOMContentLoaded", setup);
})();
