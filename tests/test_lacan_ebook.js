// Run against a generated mdBook, with the preview's root open in playwright-cli:
// playwright-cli open http://127.0.0.1:8000/
// playwright-cli run-code --filename=tests/test_lacan_ebook.js
async (page) => {
  const lesson = await page.evaluate(() =>
    new URL("s14-la-logique-du-fantasme/Leçon-16.html", location.href).href
  );
  const context = await page.context().browser().newContext({
    colorScheme: "dark", hasTouch: true, viewport: { width: 320, height: 568 },
  });

  try {
    const reader = await context.newPage();
    reader.setDefaultTimeout(5000);
    const button = name => reader.getByRole("button", { name, exact: true });
    const settings = button("设置");
    const display = reader.getByRole("group", { name: "阅读设置" }).getByRole("group", { name: "显示选项" });
    const source = display.getByRole("checkbox", { name: "原文" });
    const paged = reader.getByRole("radio", { name: "左右换页" });
    const scrolling = reader.getByRole("radio", { name: "上下滑动" });
    const pageNumber = reader.getByLabel("跳至页码");
    const main = reader.locator("main");
    const header = reader.locator("#mdbook-menu-bar");
    const footer = reader.locator(".lacan-ebook-pages");
    const check = (ok, message) => { if (!ok) throw new Error(message); };
    const atParagraph = id => reader.waitForFunction(id => {
      const bounds = document.querySelector("main").getBoundingClientRect();
      const rect = document.getElementById(id).getBoundingClientRect();
      return rect.left < bounds.right && rect.right > bounds.left &&
        rect.top < window.innerHeight && rect.bottom > 0;
    }, id);
    const tapText = async fraction => {
      const point = await main.evaluate((el, fraction) => {
        const box = el.getBoundingClientRect();
        const x = Math.round(box.left + box.width * fraction);
        for (const offset of [0, -60, 60, -120, 120, -180, 180]) {
          const y = Math.round(window.innerHeight / 2) + offset;
          const node = document.elementFromPoint(x, y);
          if (!el.contains(node) || node.closest("a, button, input, label, summary, img, pre, table, .MathJax, .MathJax_Display")) continue;
          return { x, y };
        }
      }, fraction);
      check(point, "Find a non-interactive spot in the text");
      await reader.touchscreen.tap(point.x, point.y);
    };
    const checkBars = async shown => {
      check(await header.isVisible() === shown && await footer.isVisible() === shown,
        shown ? "Show both reading bars" : "Hide both reading bars");
    };
    const toggleBars = async shown => {
      await checkBars(!shown);
      const position = () => main.evaluate(el =>
        [el.getBoundingClientRect().top, el.scrollLeft, window.scrollY].join());
      const before = await position();
      await tapText(shown ? 0.5 : 0.4);
      await checkBars(shown);
      check(await position() === before, "Overlay controls without moving the text");
    };

    await reader.goto(lesson);
    const background = () => reader.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    const original = await background();
    const idLabel = reader.locator(".paragraph-id").first();
    const summary = reader.locator(".original-block summary").first();
    const originalSummary = await summary.innerText();
    await button("电子书模式").tap();
    check(await background() === "rgb(255, 255, 255)", "Ink palette must override dark mode");
    check(await idLabel.isHidden() && await summary.locator(".original-ids").isHidden() &&
      (await summary.innerText()).trim() === "原文",
      "Hide both the paragraph label and the IDs in the source toggle");
    check((await main.boundingBox()).height > 530, "Use the full 568px screen for reading");
    await toggleBars(true);
    const exit = await button("退出电子书模式").boundingBox();
    check(exit.x + exit.width <= 320, "The exit button must fit on narrow screens");
    check(await settings.isVisible() && await button("增大字号").isHidden(),
      "Font controls belong inside settings");
    check(await pageNumber.inputValue() === "1", "Start on page one");
    await toggleBars(false);
    await tapText(0.93);
    await toggleBars(true);
    check(await pageNumber.inputValue() === "2", "Tap the right margin to turn a page");
    await tapText(0.07);
    check(await pageNumber.inputValue() === "1", "Tap the left margin to turn back");
    await reader.keyboard.press("PageDown");
    check(await pageNumber.inputValue() === "2", "PageDown turns one page");
    await reader.keyboard.press("PageUp");
    await checkBars(true);
    await button("下一页").tap();
    check(await pageNumber.inputValue() === "2", "Turn one page");
    await reader.keyboard.press("ArrowLeft");
    check(reader.url() === lesson && await pageNumber.inputValue() === "1", "Arrows must not change chapters");
    await pageNumber.fill("6");
    await reader.keyboard.press("Enter");
    check(await pageNumber.inputValue() === "6", "Jump to a page");
    await reader.keyboard.press("/");
    await reader.locator(".lacan-nav-input").focus();
    await reader.keyboard.press("ArrowRight");
    check(reader.url() === lesson && await pageNumber.inputValue() === "6", "Do not navigate while searching");
    await reader.keyboard.press("Escape");

    const current = await reader.evaluate(() => {
      const left = document.querySelector("main").getBoundingClientRect().left;
      return Array.from(document.querySelectorAll(".parallel-paragraph"))
        .find(block => block.getBoundingClientRect().right > left).id;
    });
    await reader.reload();
    await atParagraph(current);
    await toggleBars(true);
    await settings.tap();
    check(await paged.isChecked() && await button("减小字号").isVisible(), "Open paged reading settings");
    check(await source.isChecked() && await display.getByRole("checkbox", { name: "笔记" }).isVisible() &&
      await display.getByRole("checkbox", { name: "注释" }).isVisible(), "Show the lesson display options in settings");
    await scrolling.click();
    check(await pageNumber.isHidden() && await idLabel.isHidden() && await scrolling.isChecked(),
      "Vertical reading hides the pager and keeps the compact layout");
    await reader.keyboard.press("Escape");
    check(await settings.getAttribute("aria-expanded") === "false", "Escape closes settings");
    await atParagraph(current);
    await reader.reload();
    await checkBars(false);
    await atParagraph(current);

    // Scroll without a fragment so the live reading position determines the page.
    await reader.locator("#s14-16-0025").evaluate(block => {
      window.scrollBy(0, block.getBoundingClientRect().top - 8);
    });
    await reader.waitForFunction(() => window.scrollY > window.innerHeight);
    await reader.reload();
    await atParagraph("s14-16-0025");
    await toggleBars(true);
    const percent = await reader.evaluate(() =>
      Math.round(100 * window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)));
    check(await pageNumber.isHidden() && await button("上一篇").isVisible() &&
      await button("下一篇").isVisible() && (await footer.innerText()).includes(percent + "%"),
      "Show chapter controls and progress instead of a page input when scrolling");
    await toggleBars(false);
    await toggleBars(true);
    await settings.tap();
    check(await scrolling.isChecked(), "Show the saved reading direction");
    const notes = display.getByRole("checkbox", { name: "注释" });
    await notes.uncheck();
    check(await reader.evaluate(() => document.documentElement.classList.contains("hide-notes") &&
      localStorage.getItem("lacan-ebook-flow") === "scroll"), "Hiding notes must preserve vertical reading");
    await notes.check();
    await paged.click();
    check(await pageNumber.isVisible(), "Restore the pager");
    await reader.keyboard.press("Escape");
    await atParagraph("s14-16-0025");

    await reader.goto(lesson + "#s14-16-0109");
    await atParagraph("s14-16-0109");
    if (await settings.isHidden()) await toggleBars(true);
    await settings.tap();
    await button("增大字号").click();
    await reader.setViewportSize({ width: 800, height: 1000 });
    await atParagraph("s14-16-0109");
    await button("展开阅读工具").click();
    check(await settings.getAttribute("aria-expanded") === "false", "Clicking outside closes settings");
    check(await button("分享").isVisible() && await reader.locator(".lacan-tool-panel-content [data-lacan-toggle]").count() === 0,
      "Keep sharing in tools without duplicating display options");
    await settings.click();
    await source.uncheck();
    await reader.reload();
    await atParagraph("s14-16-0109");
    await checkBars(false);
    await reader.keyboard.press("Escape");
    await checkBars(true);
    await reader.locator("#mdbook-sidebar-toggle").click();
    check(await reader.locator("#mdbook-sidebar").isVisible(), "Show the table of contents");
    await reader.locator("#mdbook-sidebar-toggle").click();
    check(await main.evaluate(el => getComputedStyle(el).fontSize) === "22px",
      "Remember font size across loads");
    check(await reader.locator(".original-block").first().isHidden(), "Respect the original-text setting");
    await reader.emulateMedia({ media: "print" });
    check(await pageNumber.isHidden(), "Never print the pager");
    await reader.emulateMedia({ media: "screen" });
    await button("退出电子书模式").click();
    check(await background() === original && await pageNumber.isHidden(), "Restore the ordinary reader");
    check(await idLabel.isVisible(), "Restore the paragraph label outside e-book mode");
    await settings.click();
    await source.check();
    await settings.click();
    check(await summary.innerText() === originalSummary, "Restore the IDs in the source toggle");
    check(await reader.locator("#mdbook-sidebar").isHidden(), "Restore the sidebar setting");
    await reader.keyboard.press("ArrowRight");
    await reader.waitForURL("**/Le*on-17.html");
    return "lacan ebook browser checks passed";
  } finally {
    await context.close();
  }
}
