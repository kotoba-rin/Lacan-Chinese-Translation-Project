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
    const pageNumber = reader.getByLabel("跳至页码");
    const check = (ok, message) => { if (!ok) throw new Error(message); };
    const atParagraph = id => reader.waitForFunction(id => {
      const bounds = document.querySelector("main").getBoundingClientRect();
      const rect = document.getElementById(id).getBoundingClientRect();
      return rect.left < bounds.right && rect.right > bounds.left;
    }, id);

    await reader.goto(lesson);
    const background = () => reader.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    const original = await background();
    const idLabel = reader.locator(".paragraph-id").first();
    const summary = reader.locator(".original-block summary").first();
    const originalSummary = await summary.innerText();
    await button("电子书").tap();
    check(await background() === "rgb(255, 255, 255)", "Ink palette must override dark mode");
    check(await idLabel.isHidden() && await summary.innerText() === "原文",
      "Hide both the paragraph label and the IDs in the source toggle");
    const exit = await button("退出电子书").boundingBox();
    check(exit.x + exit.width <= 320, "The exit button must fit on narrow screens");
    check(await pageNumber.inputValue() === "1", "Start on page one");
    const body = await reader.locator("main").boundingBox();
    await reader.touchscreen.tap(body.x + body.width - 8, body.y + body.height - 10);
    check(await pageNumber.inputValue() === "2", "Tap the right margin to turn a page");
    await reader.keyboard.press("PageUp");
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
    await reader.goto(lesson + "#s14-16-0109");
    await atParagraph("s14-16-0109");
    await button("增大字号").click();
    await reader.setViewportSize({ width: 800, height: 1000 });
    await atParagraph("s14-16-0109");
    await button("展开阅读工具").click();
    await reader.locator('[data-lacan-toggle="original"]').uncheck();
    await reader.reload();
    await atParagraph("s14-16-0109");
    await reader.locator("#mdbook-sidebar-toggle").click();
    check(await reader.locator("#mdbook-sidebar").isVisible(), "Show the table of contents");
    await reader.locator("#mdbook-sidebar-toggle").click();
    check(await reader.locator("main").evaluate(el => getComputedStyle(el).fontSize) === "22px",
      "Remember font size across loads");
    check(await reader.locator(".original-block").first().isHidden(), "Respect the original-text setting");
    await reader.emulateMedia({ media: "print" });
    check(await pageNumber.isHidden(), "Never print the pager");
    await reader.emulateMedia({ media: "screen" });
    await button("退出电子书").click();
    check(await background() === original && await pageNumber.isHidden(), "Restore the ordinary reader");
    check(await idLabel.isVisible(), "Restore the paragraph label outside e-book mode");
    await button("展开阅读工具").click();
    await reader.locator('[data-lacan-toggle="original"]').check();
    await button("收起阅读工具").click();
    check(await summary.innerText() === originalSummary, "Restore the IDs in the source toggle");
    check(await reader.locator("#mdbook-sidebar").isHidden(), "Restore the sidebar setting");
    await reader.keyboard.press("ArrowRight");
    await reader.waitForURL("**/Le*on-17.html");
    return "lacan ebook browser checks passed";
  } finally {
    await context.close();
  }
}
