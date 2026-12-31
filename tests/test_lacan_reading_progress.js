// With a generated mdBook open at its root:
// playwright-cli run-code --filename=tests/test_lacan_reading_progress.js
async (page) => {
  const root = await page.evaluate(() => new URL("./", location.href).href);
  const lesson = n => root + "s14-la-logique-du-fantasme/Le%C3%A7on-" + n + ".html";
  const context = await page.context().browser().newContext({
    colorScheme: "dark", viewport: { width: 320, height: 568 },
  });
  try {
    const reader = await context.newPage();
    reader.setDefaultTimeout(6000);
    const check = (ok, message) => { if (!ok) throw new Error(message); };
    const button = name => reader.getByRole("button", { name, exact: true });
    const settings = button("设置");
    const clear = button("清除全书阅读进度");
    const goTo = id => reader.locator("#" + id).evaluate(block => {
      window.scrollBy(0, block.getBoundingClientRect().top - 70);
    });
    const at = id => reader.waitForFunction(id => {
      const rect = document.getElementById(id).getBoundingClientRect();
      return rect.bottom > 55 && rect.top < innerHeight;
    }, id);
    const savedAt = id => reader.waitForFunction(id => {
      const mark = localStorage.getItem("lacan-ebook-position:" + location.pathname);
      return mark && JSON.parse(mark).id === id;
    }, id);
    const noProgress = () => reader.evaluate(() => {
      const prefix = "lacan-ebook-position:" + new URL(path_to_root + "./", location.href).pathname;
      return !Object.keys(localStorage).some(key => key.startsWith(prefix));
    });

    await reader.goto(lesson(16));
    const toggle = await button("电子书模式").boundingBox();
    check(toggle.x + toggle.width <= 320, "Both toolbar buttons fit on a narrow screen");
    await settings.click();
    check(await clear.isVisible() && await button("增大字号").isHidden(),
      "Ordinary reading exposes progress settings without e-book controls");
    await reader.keyboard.press("Escape");
    check(await clear.isHidden(), "Escape closes settings in ordinary reading");
    await goTo("s14-16-0025");
    await savedAt("s14-16-0025");
    await reader.goto(lesson(15));
    check(await reader.evaluate(() => scrollY === 0), "A new article starts at the top");
    await goTo("s14-15-0020");
    // Leave immediately, before the debounced save.
    await reader.goto(lesson(16) + "?from=index");
    await at("s14-16-0025");
    const other = await context.newPage();
    await other.goto(lesson(15));
    await other.waitForFunction(() => {
      const rect = document.getElementById("s14-15-0020").getBoundingClientRect();
      return rect.top < 120 && rect.bottom > 55;
    });

    // Follow a deep link, read on, then fetch a revision with new content
    // above the current paragraph. The old pixel offset and hash are stale.
    await reader.goto(lesson(16) + "?rev=1#s14-16-0109");
    await at("s14-16-0109");
    await goTo("s14-16-0025");
    await savedAt("s14-16-0025");
    await reader.route(lesson(16) + "?rev=1", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("<main>", '<main><div id="revision" style="height:1200px"></div>');
      await route.fulfill({ response, body });
    }, { times: 1 });
    await settings.click();
    await Promise.all([reader.waitForEvent("load"), button("更新本页内容").click()]);
    check(await reader.locator("#revision").count() === 1, "Load the updated page");
    await at("s14-16-0025");
    await savedAt("s14-16-0025");
    check(await other.evaluate(() => !!localStorage.getItem("lacan-ebook-position:" + location.pathname)),
      "Updating one article keeps the other article's progress");

    const siblingKey = await reader.evaluate(async () => {
      if (window.caches) {
        const cache = await caches.open("page-content");
        await cache.put(location.href, new Response("cached article"));
      }
      localStorage.setItem("lacan-ebook-size", "22");
      localStorage.setItem("lacan-toggle-notes", "false");
      localStorage.setItem("unrelated", "keep");
      const path = new URL(path_to_root, location.href).pathname;
      if (path === "/") return null;
      const sibling = "lacan-ebook-position:" + path.slice(0, -1) + "-other/index.html";
      localStorage.setItem(sibling, "keep");
      return sibling;
    });
    await settings.click();
    await clear.click();
    check((await reader.getByRole("status").filter({ hasText: "已清除" }).count()) === 1,
      "Report a successful clear");
    check(await noProgress(), "Clear all articles");
    // Check the clear action itself. WebKit can discard an ephemeral
    // context's Cache Storage when the last document is reloaded.
    check(await reader.evaluate(async () => {
      if (!window.caches) return true;
      const content = await caches.match(location.href);
      return content && await content.text() === "cached article";
    }), "Clearing reading progress must leave page content caches intact");
    await other.close();
    await reader.reload();
    check(await noProgress() && await reader.evaluate(() => scrollY === 0),
      "Closing an idle tab and reloading must not revive cleared progress");
    check(await reader.evaluate(key => localStorage.getItem("lacan-ebook-size") === "22" &&
      localStorage.getItem("lacan-toggle-notes") === "false" && localStorage.getItem("unrelated") === "keep" &&
      (!key || localStorage.getItem(key) === "keep"), siblingKey),
      "Keep display preferences, sibling readers and unrelated storage");

    await goTo("s14-16-0025");
    await savedAt("s14-16-0025");
    await button("电子书模式").click();
    await reader.keyboard.press("Escape");
    await settings.click();
    await clear.click();
    await button("增大字号").click();
    await reader.reload();
    check(await noProgress() && await reader.getByLabel("跳至页码").inputValue() === "1",
      "Reflow after clearing must not save the old page");
    await reader.keyboard.press("PageDown");
    check(!await noProgress(), "A new page turn starts saving again");
    await reader.keyboard.press("Escape");
    await settings.click();
    await reader.getByRole("radio", { name: "上下滑动" }).click();
    await clear.click();
    await button("增大字号").click();
    await reader.reload();
    check(await noProgress() && await reader.evaluate(() => scrollY === 0),
      "Changing font size in scroll mode must not undo clearing");
    return "lacan reading progress browser checks passed";
  } finally {
    await context.close();
  }
}
