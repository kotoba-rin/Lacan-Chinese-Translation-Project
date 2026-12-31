  var shareOptions = {
    visibleOnly: false,
    filenamePrefix: "lacan-",
    keepToolsOpen: false,
  };

  function elementText(element) {
    if (!element) {
      return "";
    }
    return normalizeText(element.innerText || element.textContent || "");
  }

  function collectTexts(section, selector) {
    var parts = [];
    var nodes = section.querySelectorAll(selector);
    Array.prototype.forEach.call(nodes, function (node) {
      var text = elementText(node);
      if (text) {
        parts.push(text);
      }
    });
    return parts.join("\n\n");
  }

  function collectSnippet(section) {
    var snippet = newSnippet(section);

    var translation = elementText(section.querySelector(".translation-block"));
    if (translation) {
      snippet.blocks.push({ kind: "translation", label: "译文", text: translation });
    }

    if (!document.documentElement.classList.contains("hide-notes")) {
      var notes = collectTexts(section, ".note-block:not(.original-notes)");
      if (notes) {
        snippet.blocks.push({ kind: "note", label: "注释", text: notes });
      }
    }

    if (!document.documentElement.classList.contains("hide-commentary")) {
      var commentary = collectTexts(section, ".commentary-block");
      if (commentary) {
        snippet.blocks.push({ kind: "commentary", label: "笔记", text: commentary });
      }
    }

    if (!document.documentElement.classList.contains("hide-original")) {
      var original = collectTexts(section, ".original-paragraph");
      if (original) {
        snippet.blocks.push({ kind: "original", label: "原文", text: original });
      }
    }

    return snippet;
  }

  function selectedSnippets() {
    return selectedSections().map(collectSnippet);
  }

  function buildParagraphUrl(section) {
    var anchor = getAnchorId(section);
    // Derive from the current reader URL so QR codes work on any domain or subpath deployment.
    var url = new URL(window.location.href);
    url.search = "";
    url.hash = anchor || "";
    return url.toString();
  }
