// With the generated mdBook root open in playwright-cli:
// playwright-cli run-code --filename=tests/test_lacan_note_navigation.js
async (page) => {
  const lesson = new URL("s14-la-logique-du-fantasme/Leçon-16.html", page.url()).href;
  const context = await page.context().browser().newContext({
    hasTouch: true, isMobile: true, viewport: { width: 360, height: 600 },
  });
  try {
    const reader = await context.newPage();
    reader.setDefaultTimeout(6000);
    // A paragraph can span several pages. Hit-test the actual marker before
    // tapping it so Playwright cannot auto-scroll and mask an incorrect jump.
    const point = async id => {
      const handle = await reader.waitForFunction(id => {
        const marker = document.getElementById(id);
        for (const rect of marker.getClientRects()) {
          const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
          if (marker.contains(document.elementFromPoint(x, y))) return { x, y };
        }
      }, id);
      const result = await handle.jsonValue();
      await handle.dispose();
      return result;
    };
    const landed = async id => {
      await reader.waitForURL(url => decodeURIComponent(url.hash.slice(1)) === id);
      await reader.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      return point(id);
    };
    await reader.goto(lesson);
    for (const mode of ["ordinary", "scroll", "pages"]) {
      await reader.evaluate(mode => {
        localStorage.setItem("lacan-ebook", String(mode !== "ordinary"));
        localStorage.setItem("lacan-ebook-flow", mode === "pages" ? "pages" : "scroll");
        localStorage.setItem("lacan-ebook-size", "24");
        localStorage.setItem("lacan-toggle-original", "true");
      }, mode);
      await reader.goto(lesson + "?mode=" + mode);
      await reader.evaluate(() => document.fonts.ready);
      const ids = new Set();
      for (const [paragraph, count, label] of [["0003", 2, "[注]"], ["0016", 1, "[注1]"]]) {
        const section = reader.locator("#s14-16-" + paragraph);
        const refs = section.locator(".translation-block a.note-ref");
        const notes = section.locator(".note-block a.note-backref");
        if (await refs.count() !== count || await notes.count() !== count)
          throw new Error(mode + ": missing note pair in " + paragraph);
        for (let i = 0; i < count; i++) {
          const ref = refs.nth(i), note = notes.nth(i);
          const refId = await ref.getAttribute("id"), noteId = await note.getAttribute("id");
          if (!refId || !noteId || ids.has(refId) || ids.has(noteId) || refId === noteId ||
              await ref.textContent() !== label || await note.textContent() !== label ||
              await ref.getAttribute("href") !== "#" + noteId || await note.getAttribute("href") !== "#" + refId)
            throw new Error(mode + ": wrong pair in " + paragraph + " at index " + i);
          ids.add(refId).add(noteId);
          await ref.evaluate(el => { location.hash = el.id; });
          const start = await landed(refId);
          await reader.touchscreen.tap(start.x, start.y);
          const back = await landed(noteId);
          await reader.touchscreen.tap(back.x, back.y);
          await landed(refId);
          if (i === 1) {
            await reader.goBack();
            await landed(noteId);
            await reader.goForward();
            await landed(refId);
          }
        }
      }
    }

    // A French footnote's return arrow can point into a folded original.
    // Keep it folded and show the matching printed number in the translation.
    const source = reader.locator("#s14-16-0016 details.original-block");
    await source.locator("summary").evaluate(el => el.click());
    const french = source.locator(".footnote-reference").first();
    await reader.waitForFunction(() => !document.querySelector("#s14-16-0016 .footnote-reference").id);
    const definition = await french.locator("a").getAttribute("href");
    const backLink = reader.locator(definition + ' a[href^="#fr-"]').first();
    const anchor = await backLink.getAttribute("href");
    await backLink.evaluate(el => el.click());
    await reader.waitForURL("**" + anchor);
    await point(await reader.locator("#s14-16-0016 .note-ref").getAttribute("id"));
    if (await source.evaluate(el => el.open)) throw new Error("Footnote expanded the original");

    // Adjacent labels must remain two independent tap targets. A reader who
    // hides notes can still consult just one without changing that preference.
    await reader.evaluate(() => localStorage.setItem("lacan-toggle-notes", "false"));
    await reader.goto(new URL("Leçon-14.html", lesson).href);
    const section = reader.locator("#s14-14-0004");
    const labels = await section.locator(".translation-block a.note-ref").allTextContents();
    if (labels.join("|") !== "[注1]|[注]") throw new Error("Adjacent note links overlap");
    const ref = section.locator("a.note-ref").nth(1), note = section.locator("a.note-backref").nth(1);
    const refId = await ref.getAttribute("id"), noteId = await note.getAttribute("id");
    await ref.evaluate(el => { location.hash = el.id; });
    const start = await landed(refId);
    await reader.touchscreen.tap(start.x, start.y);
    const back = await landed(noteId);
    if (await section.locator("a.note-backref").first().isVisible()) throw new Error("Unrelated note revealed");
    await reader.touchscreen.tap(back.x, back.y);
    await landed(refId);
    if (await note.isVisible() || await reader.evaluate(() => localStorage.getItem("lacan-toggle-notes")) !== "false")
      throw new Error("Note preview changed the saved preference");
    return "lacan note navigation browser checks passed";
  } finally {
    await context.close();
  }
}
