  var toolbar = {
    searchPlaceholder: "搜索标题、知识卡或段落 ID",
    waitForComposition: false,
    light: "浅色 · 纽约时报",
    navy: "暗色 · 纽约时报",
  };

  function isEnabled(name) {
    try {
      var stored = window.localStorage.getItem(key(name));
      return stored === null || stored === "true";
    } catch (error) {
      return !document.documentElement.classList.contains(toggles[name]);
    }
  }

  function applyAll() {
    Object.keys(toggles).forEach(function (name) {
      applyToggle(name, isEnabled(name));
    });
  }

  // The lesson renderer supplies controls and may repeat them in the print view.
  function mountControls() {
    var panel = document.querySelector(".reading-controls");
    if (panel) {
      var oldToggle = panel.querySelector(".lacan-tool-search-toggle");
      if (oldToggle) oldToggle.remove();
      ensureToolPanel(panel);
    }
    applyAll();
    window.addEventListener("pageshow", function (event) {
      if (event.persisted) applyAll();
    });

    Array.prototype.forEach.call(document.querySelectorAll(".parallel-paragraph"), function (section) {
      ensureParagraphAnchors(section);
    });

    Object.keys(toggles).forEach(function (name) {
      var controls = document.querySelectorAll('[data-lacan-toggle="' + name + '"]');
      Array.prototype.forEach.call(controls, function (control) {
        control.addEventListener("change", function () {
          applyToggle(name, control.checked);
          rememberToggles([name]);
        });
      });
    });
  }
