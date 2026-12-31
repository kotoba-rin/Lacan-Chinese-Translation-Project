// With the generated mdBook root open in playwright-cli:
// playwright-cli run-code --filename=tests/test_lacan_navigation_settings.js
async (page) => {
  const lesson = new URL("s12-problemes-cruciaux-pour-la-psychanalyse/Leçon-16.html", page.url()).href;
  const context = await page.context().browser().newContext({
    hasTouch: true, isMobile: true, viewport: { width: 390, height: 760 },
  });
  try {
    const reader = await context.newPage();
    reader.setDefaultTimeout(6000);
    const link = reader.locator('.note-block a[href="#Die_Bedeutung_der_Vokalfolge"]').first();
    const paragraph = reader.locator("#s12-16-0284");
    const source = paragraph.locator("details.original-block");
    const center = locator => locator.evaluate(el => el.scrollIntoView({ block: "center", inline: "center" }));
    const check = (ok, message) => { if (!ok) throw new Error(message); };
    const preferences = () => reader.evaluate(() => JSON.stringify({
      settings: Array.from(document.querySelectorAll("#lacan-ebook-options input"), el => el.checked),
      classes: Array.from(document.documentElement.classList).filter(c => /^(hide-|lacan-ink|lacan-ebook$)/.test(c)).sort(),
      size: getComputedStyle(document.querySelector("main")).fontSize,
      stored: Object.keys(localStorage).filter(k => /^lacan-(toggle-|ebook($|-flow|-size))/.test(k))
        .sort().map(k => [k, localStorage[k]]),
    }));
    const inView = selector => reader.waitForFunction(selector => {
      const box = document.querySelector("main").getBoundingClientRect();
      return Array.from(document.querySelector(selector).getClientRects()).some(r =>
        r.left < box.right && r.right > box.left && r.bottom > 0 && r.top < innerHeight);
    }, selector);
    const verify = async (mode, before, collapsed) => {
      await reader.waitForURL("**#Die_Bedeutung_der_Vokalfolge");
      await inView("#s12-16-0284 .translation-block");
      check(await preferences() === before, mode + ": navigation changed the reading preferences");
      if (collapsed) check(!await source.evaluate(el => el.open), mode + ": link expanded a collapsed original");
      else check(await source.isHidden(), mode + ": link revealed hidden original text");
    };

    await reader.goto(lesson);
    for (const mode of ["scroll", "pages", "ordinary"]) {
      // The annotation links to an ID present only inside the French text.
      for (const collapsed of [true, false]) {
        await reader.evaluate(({ mode, collapsed }) => {
          localStorage.setItem("lacan-ebook", String(mode !== "ordinary"));
          localStorage.setItem("lacan-ebook-flow", mode === "pages" ? "pages" : "scroll");
          localStorage.setItem("lacan-ebook-size", "24");
          localStorage.setItem("lacan-toggle-original", String(collapsed));
          localStorage.setItem("lacan-toggle-commentary", "false");
        }, { mode, collapsed });
        await reader.goto(lesson + "?mode=" + mode + "&collapsed=" + collapsed);
        if (collapsed) {
          await center(source.locator("summary"));
          await source.locator("summary").tap();
          check(!await source.evaluate(el => el.open), "Collapse the target original before navigating");
        }
        // Start with a previous in-page jump, which affects WebKit history traversal.
        await reader.evaluate(() => { location.hash = "s12-16-0001"; });
        await reader.waitForURL("**#s12-16-0001");
        await inView("#s12-16-0001");
        const before = await preferences();
        for (let visit = 0; visit < 2; visit++) {
          await center(link);
          await link.tap();
          await verify(mode, before, collapsed);
        }
        await reader.goBack();
        await reader.waitForURL("**#s12-16-0001");
        await inView("#s12-16-0001");
        await reader.goForward();
        await verify(mode, before, collapsed);
        if (collapsed) {
          await center(source.locator("summary"));
          await source.locator("summary").tap();
          await source.locator("#Die_Bedeutung_der_Vokalfolge").waitFor({ state: "attached" });
        }
      }
    }

    // Back must use the latest choices, including when the browser restores
    // the old document and its form controls from the back/forward cache.
    await reader.locator(".lacan-ebook-toggle").click();
    await reader.goto(new URL("Leçon-17.html", lesson).href);
    await reader.keyboard.press("Escape");
    await reader.locator(".lacan-settings-toggle").click();
    await reader.locator('[data-lacan-toggle="original"]').check();
    await reader.locator('[data-lacan-toggle="notes"]').uncheck();
    await reader.locator('input[value="pages"]').check();
    await reader.getByRole("button", { name: "增大字号" }).click();
    const latest = await preferences();
    await reader.goBack();
    check(await preferences() === latest, "Back restored stale controls or preferences");
    await reader.goForward();
    check(await preferences() === latest, "Forward changed the reading settings");
    await reader.evaluate(() => {
      localStorage.setItem("lacan-toggle-original", "false");
      localStorage.setItem("lacan-toggle-notes", "true");
      localStorage.setItem("lacan-ebook-flow", "scroll");
      localStorage.setItem("lacan-ebook-size", "22");
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    check(await reader.evaluate(() =>
      document.querySelector('[data-lacan-toggle="notes"]').checked &&
      !document.querySelector('[data-lacan-toggle="original"]').checked &&
      document.querySelector('input[value="scroll"]').checked &&
      !document.documentElement.classList.contains("lacan-ebook") &&
      getComputedStyle(document.querySelector("main")).fontSize === "22px" &&
      !document.querySelector(".original-block").getClientRects().length
    ), "A cached chapter must use the current settings");
    return "lacan navigation settings browser checks passed";
  } finally {
    await context.close();
  }
}
