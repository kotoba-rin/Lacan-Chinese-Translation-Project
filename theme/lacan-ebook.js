(function () {
  "use strict";

  function read(key) {
    try { return localStorage.getItem(key); } catch (error) { return null; }
  }

  function save(key, value) {
    try { localStorage.setItem(key, value); } catch (error) { /* Session only. */ }
  }

  function setup() {
    var root = document.documentElement;
    var main = document.querySelector("#mdbook-content main");
    var menu = document.getElementById("mdbook-menu-bar");
    if (!main || !menu || /\/print\.html$/.test(location.pathname)) return;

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
      '<div id="lacan-ebook-options" role="group" aria-label="电子书模式设置" hidden>' +
        '<div class="lacan-ebook-fonts">字号' +
          '<button type="button" aria-label="减小字号">A−</button>' +
          '<output aria-label="当前字号"></output>' +
          '<button type="button" aria-label="增大字号">A+</button>' +
        '</div>' +
        '<fieldset><legend>阅读方式</legend>' +
          '<label><input type="radio" name="lacan-flow" value="pages"><span>左右换页</span></label>' +
          '<label><input type="radio" name="lacan-flow" value="scroll"><span>上下滑动</span></label>' +
        '</fieldset>' +
      '</div>';
    var settingsToggle = settings.querySelector("button");
    var options = settings.querySelector("#lacan-ebook-options");
    var fonts = options.querySelector(".lacan-ebook-fonts");
    var sizeLabel = fonts.querySelector("output");
    var pagesChoice = options.querySelector('[value="pages"]');
    var scrollChoice = options.querySelector('[value="scroll"]');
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
    pagesChoice.checked = canPaginate && read("lacan-ebook-flow") !== "scroll";
    scrollChoice.checked = !pagesChoice.checked;
    var enabled = false;
    var paged = false;
    var size = Number(read("lacan-ebook-size")) || 20;
    var page = 0;
    var total = 1;
    var step = 1;
    var positionKey = "lacan-ebook-position:" + location.pathname;
    var position = { page: 0 };
    var pending = false;
    var scrollTimer;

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
      if (!block) return { page: paged ? page : 0 };
      var bounds = block.getBoundingClientRect();
      var mark = { id: block.id, index: low };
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
        mark.fraction = Math.max(0, (edge - bounds.top) / bounds.height);
      }
      return mark;
    }

    function landmark(mark) {
      var block = (mark.id && document.getElementById(mark.id)) || blocks[mark.index];
      if (!block || block.getClientRects().length) return block;
      // Hiding a translation or note can remove the current target. Prefer
      // its paragraph, then the following text, then the last visible block.
      var section = block.closest(".parallel-paragraph, .original-notes") || block;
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

    function rememberScroll() {
      if (enabled && !paged && !window.matchMedia("print").matches) {
        save(positionKey, JSON.stringify(bookmark()));
        updateProgress();
      }
    }

    function restoreScroll(mark) {
      var block = landmark(mark);
      if (!block || !main.contains(block)) {
        window.scrollTo(0, 0);
        return;
      }
      var rect = block.getBoundingClientRect();
      var offset = rect.height * (mark.fraction || 0);
      window.scrollBy(0, rect.top + offset - readingTop());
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
      save(positionKey, JSON.stringify(position));
    }

    function layout(mark) {
      if (!paged || !main.clientWidth || window.matchMedia("print").matches) return;
      var gap = parseFloat(getComputedStyle(main).columnGap) || 0;
      step = main.getBoundingClientRect().width + gap;
      total = Math.max(1, Math.round((main.scrollWidth + gap) / step));
      var block = landmark(mark);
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
      if (!enabled || pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        if (paged) layout(position);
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
        rememberScroll();
      }
    }

    function setMode(on, initial) {
      var mark = paged ? position : bookmark();
      if (initial) {
        try { mark = JSON.parse(read(positionKey)) || mark; } catch (error) { /* Start at the top. */ }
        mark = target() || mark;
      }
      if (!on) {
        rememberScroll();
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
      setMode(!enabled, false);
      save("lacan-ebook", String(enabled));
    });

    function setOptions(open) {
      settingsToggle.setAttribute("aria-expanded", String(open));
      options.hidden = !open;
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
    document.addEventListener("click", function (event) {
      if (!options.hidden && !settings.contains(event.target)) setOptions(false);
    });
    options.addEventListener("change", function (event) {
      save("lacan-ebook-flow", event.target.value);
      applyFlow(paged ? position : bookmark());
    });
    fonts.addEventListener("click", function (event) {
      if (event.target.tagName !== "BUTTON") return;
      var mark = paged ? position : bookmark();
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
      if (!enabled || paged) return;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(rememberScroll, 150);
    }, { passive: true });
    window.addEventListener("pagehide", rememberScroll);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) rememberScroll();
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
      if (!enabled || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      var key = event.key;
      var editing = event.isComposing || event.target.isContentEditable ||
        event.target.closest("input, textarea, select, #mdbook-sidebar, .lacan-tool-panel-content, .MathJax");
      if ((key === "ArrowLeft" || key === "ArrowRight") &&
          (paged || editing || !options.hidden)) event.stopPropagation();
      if (root.classList.contains("lacan-nav-open") ||
          document.getElementById("mdbook-help-container").style.display === "flex") return;
      if (key === "Escape" && !options.hidden) {
        setOptions(false);
        settingsToggle.focus({ preventScroll: true });
        event.preventDefault();
        return;
      }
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
      if (event.target !== input && !options.contains(event.target)) reflow();
    });
    main.addEventListener("toggle", reflow, true);
    main.addEventListener("load", reflow, true);
    window.addEventListener("resize", reflow);
    function followLink() {
      if (!enabled) return;
      if (window.LacanNavigationSearch) window.LacanNavigationSearch.close();
      var mark = target() || { page: 0 };
      if (paged) layout(mark);
      else restoreScroll(mark);
    }
    window.addEventListener("hashchange", followLink);
    document.addEventListener("click", function (event) {
      if (!enabled || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
      var link = event.target.closest("a[href]");
      if (link && link.hash && link.href === location.href) {
        event.preventDefault();
        followLink();
      }
    });
    window.addEventListener("load", function () {
      reflow();
      if (window.MathJax && window.MathJax.Hub) window.MathJax.Hub.Queue(reflow);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(reflow);
    if (window.ResizeObserver) new ResizeObserver(reflow).observe(main);
    if (root.classList.contains("lacan-ink")) setMode(true, true);
  }

  document.addEventListener("DOMContentLoaded", setup);
})();
