// With the generated mdBook root open in playwright-cli:
// playwright-cli run-code --filename=tests/test_lacan_card_navigation.js
async (page) => {
  const lesson = await page.evaluate(() =>
    new URL("s14-la-logique-du-fantasme/Leçon-16.html", location.href).href);
  const context = await page.context().browser().newContext({
    hasTouch: true, viewport: { width: 390, height: 760 },
  });
  try {
    const reader = await context.newPage();
    reader.setDefaultTimeout(6000);
    const link = reader.locator("#s14-16-0107 .knowledge-card-links a").first();
    const visible = async (locator, message) => {
      await reader.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      if (!await locator.evaluate(el => {
        const area = document.querySelector("main").getBoundingClientRect();
        return Array.from(el.getClientRects()).some(rect =>
          rect.right > area.left && rect.left < area.right && rect.bottom > 0 && rect.top < innerHeight);
      })) throw new Error(message);
    };

    await reader.goto(lesson);
    for (const mode of ["ordinary", "scroll", "pages"]) {
      await reader.evaluate(mode => {
        localStorage.setItem("lacan-ebook", String(mode !== "ordinary"));
        localStorage.setItem("lacan-ebook-flow", mode);
      }, mode);
      // Follow an early paragraph link, then read on to a different paragraph.
      const entry = lesson + "?mode=" + mode + "#s14-16-0004";
      await reader.goto(entry);
      await link.evaluate(el => el.scrollIntoView({ block: "center", inline: "center" }));
      await visible(link, mode + ": reach the card link");
      await link.click();
      await reader.waitForURL(/Pas%20sans/);
      // Another tab can change the article's shared progress while we read the card.
      await reader.evaluate(url => {
        localStorage.setItem("lacan-ebook-position:" + new URL(url).pathname,
          JSON.stringify({ id: "s14-16-0025" }));
        // Leave before the pending card scroll has been saved.
        window.scrollTo(0, document.documentElement.scrollHeight);
      }, lesson);
      await reader.goBack();
      if (reader.url() !== entry) throw new Error(mode + ": keep the original history entry");
      await visible(link, mode + ": Back should restore the page containing the card link");
      await reader.waitForTimeout(250); // Past the scroll debounce.
      if (!await reader.evaluate(() =>
        JSON.parse(localStorage.getItem("lacan-ebook-position:" + location.pathname)).id === "s14-16-0025"))
        throw new Error(mode + ": restoring the view must not overwrite the other tab's progress");
      await reader.goForward();
      await reader.waitForURL(/Pas%20sans/);
      await reader.goBack();
      await visible(link, mode + ": Forward then Back should return to the same place");

      // A deliberate link to another paragraph (an alias of a merged block)
      // still takes precedence over the previous visit to this lesson.
      await link.click();
      await reader.waitForURL(/Pas%20sans/);
      await reader.locator('main a[href$="#s14-16-0098"]').first().click();
      await reader.waitForURL("**#s14-16-0098");
      await visible(reader.locator("#s14-16-0097"), mode + ": follow the explicit paragraph link");
    }
    // S8, lesson 9 links to the same Diotima card from two places on screen.
    // The phone's browser bars expand when opening the card.
    const transfer = new URL("../s8-le-transfert/Leçon-09.html", lesson).href;
    for (const [mode, paragraph] of [
      ["ordinary", "0015"], ["scroll", "0015"], ["scroll", "0017"], ["pages", "0017"],
    ]) {
      const label = mode + " s8-09-" + paragraph;
      await reader.setViewportSize({ width: 402, height: 780 });
      await reader.evaluate(mode => {
        localStorage.setItem("lacan-ebook", String(mode !== "ordinary"));
        localStorage.setItem("lacan-ebook-flow", mode);
        for (const key of ["original", "notes", "commentary"])
          localStorage.setItem("lacan-toggle-" + key, "false");
      }, mode);
      await reader.goto(transfer);
      const source = reader.locator("#s8-09-" + paragraph + " .knowledge-card-links a")
        .filter({ hasText: "狄奥提玛的凡人不朽" });
      await source.evaluate((el, nearBottom) => {
        el.scrollIntoView({ block: "center", inline: "center" });
        if (nearBottom) window.scrollBy(0, el.getBoundingClientRect().top - innerHeight + 45);
      }, mode === "scroll" && paragraph === "0017");
      await visible(source, label + ": reach the source link");
      const { card, top } = await source.evaluate(el => ({
        card: el.href, top: el.getBoundingClientRect().top,
      }));
      await source.tap();
      await reader.waitForURL(card);
      await reader.setViewportSize({ width: 402, height: 687 });
      await reader.goBack();
      await visible(source, label + ": return to the tapped link with the browser bars open");

      // Playwright often reloads the document on Back. Also exercise WebKit's
      // cached-page path: viewport reset, surviving history state, no new load.
      const progress = await reader.evaluate(() => {
        const saved = localStorage.getItem("lacan-ebook-position:" + location.pathname);
        window.scrollTo(0, 0);
        document.querySelector("main").scrollLeft = 0;
        window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
        return saved;
      });
      await reader.waitForTimeout(250);
      await visible(source, label + ": cached Back should stay at the tapped link");
      if (await reader.evaluate(() => localStorage.getItem("lacan-ebook-position:" + location.pathname)) !== progress)
        throw new Error(label + ": restoring the cached view should not save a new bookmark");
      if (paragraph === "0015" && Math.abs(await source.evaluate(el => el.getBoundingClientRect().top) - top) > 2)
        throw new Error(label + ": keep the link at its original height when it still fits");
    }
    return "lacan card navigation browser checks passed";
  } finally {
    await context.close();
  }
}
