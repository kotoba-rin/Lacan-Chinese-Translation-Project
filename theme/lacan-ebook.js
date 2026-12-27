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
    toggle.textContent = "电子书";
    toggle.title = "电子书模式 · 黑白分页，适合墨水屏";
    toggle.setAttribute("aria-pressed", "false");
    var fonts = document.createElement("div");
    fonts.className = "lacan-ebook-fonts";
    fonts.innerHTML =
      '<button type="button" class="icon-button" aria-label="减小字号">A−</button>' +
      '<button type="button" class="icon-button" aria-label="增大字号">A+</button>';
    var right = menu.querySelector(".right-buttons");
    menu.insertBefore(fonts, right);
    menu.insertBefore(toggle, right);

    var bar = document.createElement("nav");
    bar.className = "lacan-ebook-pages";
    bar.setAttribute("aria-label", "电子书翻页");
    bar.innerHTML =
      '<button type="button"></button>' +
      '<form><input type="number" min="1" inputmode="numeric" aria-label="跳至页码"> / ' +
      '<span></span></form>' +
      '<button type="button"></button>';
    menu.parentNode.appendChild(bar);
    var prev = bar.firstChild;
    var next = bar.lastChild;
    var input = bar.querySelector("input");
    var count = bar.querySelector("span");
    var previousChapter = document.querySelector(".nav-wrapper .previous");
    var nextChapter = document.querySelector(".nav-wrapper .next");
    var title = menu.querySelector(".menu-title");
    var bookTitle = title.textContent;
    var heading = main.querySelector("h1");
    var chapterHelp = document.querySelector("#mdbook-help-popup p");
    var pageHelp = document.createElement("p");
    pageHelp.textContent = "按 ← / → 或 Page Up / Page Down 翻页，按 Home / End 到达篇首或篇末。";
    var sidebar = document.getElementById("mdbook-sidebar-toggle-anchor");
    var toc = document.getElementById("mdbook-sidebar");
    var sidebarWasOpen;
    var canPaginate = !!(window.CSS && CSS.supports && CSS.supports("column-fill", "auto"));
    var active = false;
    var size = Number(read("lacan-ebook-size")) || 20;
    var page = 0;
    var total = 1;
    var step = 1;
    var positionKey = "lacan-ebook-position:" + location.pathname;
    var position = { page: 0 };
    var pending = false;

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
      if (active ? page === 0 : window.scrollY < 1) return { page: 0 };
      var low = 0;
      var high = blocks.length;
      var edge = active ? main.getBoundingClientRect().left : menu.offsetHeight + 24;
      while (low < high) {
        var mid = Math.floor((low + high) / 2);
        var rect = blocks[mid].getBoundingClientRect();
        var before = active ? rect.right <= edge : rect.bottom <= edge;
        if (before || !rect.height) low = mid + 1;
        else high = mid;
      }
      var block = blocks[low];
      if (!block) return { page: page };
      var offset = active ? Math.max(0, page - pageOf(block.getBoundingClientRect())) : 0;
      return { id: block.id, index: low, offset: offset, page: page };
    }

    function landmark(mark) {
      return (mark.id && document.getElementById(mark.id)) || blocks[mark.index];
    }

    function showPage(number, mark) {
      page = Math.max(0, Math.min(total - 1, Math.round(number)));
      main.scrollLeft = page * step;
      if (document.activeElement !== input) input.value = page + 1;
      input.max = total;
      count.textContent = total;
      prev.textContent = page || !previousChapter ? "上一页" : "上一篇";
      next.textContent = page < total - 1 || !nextChapter ? "下一页" : "下一篇";
      prev.disabled = !page && !previousChapter;
      next.disabled = page === total - 1 && !nextChapter;
      prev.setAttribute("aria-label", prev.textContent);
      next.setAttribute("aria-label", next.textContent);
      prev.setAttribute("aria-keyshortcuts", page > 0 ? "ArrowLeft PageUp" : "");
      next.setAttribute("aria-keyshortcuts", page < total - 1 ? "ArrowRight PageDown" : "");
      // Keep the requested landmark through successive image/font/MathJax
      // reflows, even if the previous paragraph now shares the same page.
      position = mark || bookmark();
      save(positionKey, JSON.stringify(position));
    }

    function layout(mark) {
      if (!active || !main.clientWidth || window.matchMedia("print").matches) return;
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
      showPage(Math.min(first + (Number(mark.offset) || 0), last), mark);
    }

    function reflow() {
      if (!active || pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        layout(position);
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
      fonts.firstChild.disabled = size === 16;
      fonts.lastChild.disabled = size === 32;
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
      if (!active) return;
      event.stopImmediatePropagation();
      setSidebar(sidebar.checked);
      reflow();
    }, true);

    function setMode(enabled, initial) {
      var mark = active ? position : bookmark();
      if (initial) {
        try { mark = JSON.parse(read(positionKey)) || mark; } catch (error) { /* Start at the top. */ }
        mark = target() || mark;
      }
      if (active && !enabled) {
        setSidebar(sidebarWasOpen);
        // Commit the restored width before mdBook re-enables its animation.
        // A moving sidebar would shift the paragraph after scrollIntoView.
        main.getBoundingClientRect();
      }
      // Older WebViews still get the high-contrast palette and normal
      // scrolling. Never conceal content behind a broken one-page view.
      active = enabled && canPaginate;
      root.classList.toggle("lacan-ink", enabled);
      root.classList.toggle("lacan-ebook", active);
      toggle.setAttribute("aria-pressed", String(enabled));
      toggle.textContent = enabled ? "退出电子书" : "电子书";
      toggle.title = enabled ? "退出电子书模式" : "电子书模式 · 黑白分页，适合墨水屏";
      if (enabled) setSize(size);
      if (!canPaginate) return;
      title.textContent = active && heading ? heading.textContent.trim() : bookTitle;
      if (chapterHelp) {
        if (active) chapterHelp.replaceWith(pageHelp);
        else pageHelp.replaceWith(chapterHelp);
      }
      if (enabled) {
        sidebarWasOpen = sidebar.checked;
        setSidebar(false);
        window.scrollTo(0, 0);
        layout(mark);
      } else {
        var block = landmark(mark);
        if (block) block.scrollIntoView();
        else window.scrollTo(0, 0);
      }
    }

    toggle.addEventListener("click", function () {
      var enabled = !root.classList.contains("lacan-ink");
      setMode(enabled, false);
      save("lacan-ebook", String(enabled));
    });

    fonts.addEventListener("click", function (event) {
      if (event.target.tagName !== "BUTTON") return;
      setSize(size + (event.target === fonts.firstChild ? -2 : 2));
      save("lacan-ebook-size", size);
      layout(position);
    });
    prev.addEventListener("click", function () {
      if (page === 0 && previousChapter) previousChapter.click();
      else showPage(page - 1);
    });
    next.addEventListener("click", function () {
      if (page === total - 1 && nextChapter) nextChapter.click();
      else showPage(page + 1);
    });
    input.addEventListener("focus", function () { input.select(); });
    input.form.addEventListener("submit", function (event) {
      event.preventDefault();
      showPage((Number(input.value) || page + 1) - 1);
      input.blur();
    });
    input.addEventListener("blur", function () { input.value = page + 1; });

    // Focus, browser find and fragment links can scroll an overflow:hidden
    // element independently of our controls. Realign it to a complete column.
    main.addEventListener("scroll", function () {
      if (!active || pending || window.matchMedia("print").matches ||
          Math.abs(main.scrollLeft - page * step) < 1) return;
      showPage(main.scrollLeft / step);
    });

    // mdBook handles arrows on document without checking defaultPrevented.
    // Keep them local to the reader, even when editing a search or page number.
    document.addEventListener("keydown", function (event) {
      if (!active || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      var key = event.key;
      if (key === "ArrowLeft" || key === "ArrowRight") event.stopPropagation();
      if (event.isComposing || event.target.isContentEditable ||
          event.target.closest("input, textarea, select, #mdbook-sidebar, .lacan-tool-panel-content, .MathJax") ||
          root.classList.contains("lacan-nav-open") ||
          document.getElementById("mdbook-help-container").style.display === "flex") return;
      if (key === "PageDown" || key === "ArrowRight") showPage(page + 1);
      else if (key === "PageUp" || key === "ArrowLeft") showPage(page - 1);
      else if (key === "Home") showPage(0);
      else if (key === "End") showPage(total - 1);
      else return;
      event.preventDefault();
    }, true);

    main.addEventListener("click", function (event) {
      if (!active || event.defaultPrevented || event.detail !== 1 ||
          event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
          event.target.closest("a, button, input, label, summary, img, pre, table, .MathJax, .MathJax_Display") ||
          !window.getSelection().isCollapsed || root.classList.contains("lacan-share-mode") ||
          menu.querySelector('.lacan-tool-panel-toggle[aria-expanded="true"]')) return;
      var box = main.getBoundingClientRect();
      var x = (event.clientX - box.left) / box.width;
      if (x < 0.25) showPage(page - 1);
      if (x > 0.75) showPage(page + 1);
    });

    menu.addEventListener("click", function (event) {
      if (!root.classList.contains("lacan-ink")) return;
      if (event.target.closest(".menu-title, .lacan-back-to-top")) {
        event.stopPropagation();
        if (active) showPage(0);
        else window.scrollTo(0, 0);
      } else if (event.target.closest(".lacan-share-toggle, .lacan-share-clear")) {
        reflow();
      }
    }, true);
    document.addEventListener("change", function (event) {
      if (event.target !== input) reflow();
    });
    main.addEventListener("toggle", reflow, true);
    main.addEventListener("load", reflow, true);
    window.addEventListener("resize", reflow);
    function followLink() {
      if (!active) return;
      if (window.LacanNavigationSearch) window.LacanNavigationSearch.close();
      layout(target() || { page: 0 });
    }
    window.addEventListener("hashchange", followLink);
    document.addEventListener("click", function (event) {
      if (!active || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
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
