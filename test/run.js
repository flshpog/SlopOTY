// Loads this extension next to DontInfluenceMe on a stand-in page.
// usage: node test/run.js <path to DontInfluenceMe> <screenshot folder> [one section, e.g. album]
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os"), assert = require("assert");
const me = path.resolve(__dirname, ".."), dim = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]);
const only = process.argv[4];
fs.mkdirSync(out, { recursive: true });

const tracks = [["Love's in Need of Love Today", "7:05", 95], ["Have a Talk with God", "2:42", 86], ["Village Ghetto Land", "3:25", 90], ["Contusion", "3:45", 89], ["Sir Duke", "3:52", 96], ["I Wish", "4:12", 95]];
const html = (theme, name) => fs.readFileSync(path.join(__dirname, `fixtures/${name}.html`), "utf8").replace("THEME", theme)
  .replace("TRACKS", tracks.map(([t, l, r], i) => `<tr><td class="trackNumber">${i + 1}</td><td class="trackTitle"><a href="#">${t}</a><div class="length">${l}</div></td><td class="trackRating"><span>${r}</span></td></tr>`).join(""))
  .replaceAll("BLOCKS", ["Talking Book", "Innervisions", "Fulfillingness' First Finale", "Hotter Than July", "Music of My Mind"].map((t, i) => `<div class="albumBlock"><div class="image"><a href="/album/${i}.php"><img src="https://cdn.albumoftheyear.org/${i}.svg"></a></div><div class="artistTitle">Stevie Wonder</div><div class="albumTitle">${t}</div><div class="ratingRow"><div class="ratingBlock"><div class="rating">8${i}</div><div class="ratingBar"><div class="green" style="width:8${i}%"></div></div></div><div>critic score</div></div></div>`).join(""));
const cover = (n) => { const h = n === "a" ? 18 : 40 + n * 65; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="hsl(${h} 70% 45%)"/><circle cx="150" cy="150" r="115" fill="hsl(${h + 14} 80% 56%)"/><circle cx="150" cy="150" r="78" fill="hsl(${h - 8} 65% 34%)"/><circle cx="150" cy="150" r="40" fill="hsl(${h + 25} 75% 68%)"/></svg>`; };

const lateCss = (o) => html(o.theme ?? "dark", o.page).match(/<style>([\s\S]*?)<\/style>/)[1];

async function open(exts, opts = {}) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "soty-")), {
    channel: "chromium", headless: true, viewport: { width: 1600, height: 950 }, deviceScaleFactor: 2, ...opts.ctx,
    args: [`--disable-extensions-except=${exts.join()}`, `--load-extension=${exts.join()}`],
  });
  await ctx.route(/albumoftheyear\.org/, (r) => {
    if (r.request().url().endsWith("/late.css")) return setTimeout(() => r.fulfill({ contentType: "text/css", body: lateCss(opts) }), 500);
    const m = r.request().url().match(/(\w+)\.svg/);
    return m ? r.fulfill({ contentType: "image/svg+xml", body: cover(m[1]) }) : r.fulfill({ contentType: "text/html", body: opts.late ? html(opts.theme ?? "dark", opts.page).replace(/<style>[\s\S]*?<\/style>/, '<link rel="stylesheet" href="/late.css">') : html(opts.theme ?? "dark", opts.page ?? "album") });
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  await page.goto(`https://www.albumoftheyear.org/${opts.page ?? "album"}/fixture.php`);
  await page.waitForTimeout(700);
  return { ctx, page };
}
const vis = (page, s) => page.$$eval(s, (els) => els.map((e) => getComputedStyle(e).visibility));
const text = (page, s) => page.locator(s).first().textContent();
const HIDDEN = ".albumCriticScore, .albumUserScore, .albumCriticScore a, .albumUserScore a, .trackRating, .ratingBlock, .albumReviewRating, .text.gray";

// Sections share nothing, so they run a few at a time.
const SECTIONS = {
  "album": async () => {
    for (const [name, exts, opts] of [["before", [dim], {}], ["dark", [me], {}], ["light", [me], { theme: "" }], ["phone", [me], { ctx: { viewport: { width: 390, height: 844 } } }]]) {
      const { ctx, page } = await open(exts, opts);
      if (name === "before") await page.evaluate(() => document.documentElement.classList.add("dim-disabled"));
      if (name !== "before") {
        assert.equal(await text(page, ".albumUserScore"), "93.9");
        assert.equal(await text(page, ".albumCriticScore"), "100.25");
        assert.equal(await page.evaluate(() => document.documentElement.classList.contains("soty-dark")), name !== "light");
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll");
        assert(await page.evaluate(() => document.fonts.check('16px "Soty Inter"')), "font loaded");
      }
      assert.deepEqual(page.errors, []);
      await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
      await ctx.close();
    }
  },
  "pages": async () => {
    // Every other kind of page: restyled, nothing pushed around, nothing revealed.
    const boxes = (page) => page.$$eval("#centerContent img", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height].map(Math.round); }));
    await Promise.all(["home", "artist", "user", "lists"].map(async (name) => {
      for (const [suffix, opts] of [["", {}], ["-light", { theme: "" }], ["-phone", { ctx: { viewport: { width: 390, height: 844 } } }]]) {
        const stock = await open([dim], { ...opts, page: name });
        await stock.page.evaluate(() => document.documentElement.classList.add("dim-disabled"));
        const was = await boxes(stock.page);
        if (!suffix) await stock.page.screenshot({ path: `${out}/${name}-before.png`, fullPage: true });
        await stock.ctx.close();

        const { ctx, page } = await open([me], { ...opts, page: name });
        const now = await boxes(page);
        now.forEach((b, i) => {
          assert.deepEqual([b[0], b[2], b[3]].map((v, k) => Math.abs(v - [was[i][0], was[i][2], was[i][3]][k]) <= 2), [true, true, true], `${name}${suffix} image ${i} moved: ${was[i]} -> ${b}`);
          assert(Math.abs(b[1] - was[i][1]) <= 40, `${name}${suffix} image ${i} shifted: ${was[i]} -> ${b}`);
        });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}${suffix} sideways scroll`);
        const unstyled = await page.$$eval('#centerContent a[href*="/album/"] img', (e) => e.filter((i) => !/soty-cover/.test(i.className)).length);
        assert.equal(unstyled, 0, `${name} covers recognised`);
        const wrong = await page.evaluate(() => [
          !document.querySelector(".strip.soty-nav") && "nav strip not found",
          [...document.querySelectorAll(".prof img, .ah img, .lh img")].some((e) => getComputedStyle(e).borderRadius !== "50%") && "round photo lost its shape",
          parseFloat(getComputedStyle(document.querySelector(".search input")).borderRadius) < 21 && "search pill lost its shape",
          [...document.querySelectorAll(".side .card")].some((e) => !e.classList.contains("soty-surface")) && "sidebar card has no panel",
          [...document.querySelectorAll("button.showSettings")].some((e) => e.classList.contains("soty-button")) && "icon button got a capsule",
          document.querySelector(".profileNav .soty-button, .signInNotice.soty-button") && "tab or notice taken for a button",
          document.querySelector(".pageSelectSmall") && !document.querySelector(".pageSelectSmall.soty-button") && "page number is not a button",
          document.querySelector(".headerYearEnd") && getComputedStyle(document.querySelector(".headerYearEnd")).backgroundColor !== "rgb(28, 16, 36)" && "banner lost its colour",
          document.querySelector(".mustHear") && getComputedStyle(document.querySelector(".mustHear").parentElement).overflow !== "clip" && "ribbon not clipped",
        ].filter(Boolean));
        assert.deepEqual(wrong, [], name + suffix);
        assert.deepEqual(page.errors, []);
        await page.screenshot({ path: `${out}/${name}${suffix}.png`, fullPage: true });
        await ctx.close();
      }
      const { ctx, page } = await open([dim, me], { page: name });
      assert((await vis(page, ".ratingBlock, .ratingBlock *")).every((v) => v === "hidden"), `${name} scores stay hidden`);
      await ctx.close();
    }));
  },
  "late stylesheet": async () => {
    // A stylesheet that arrives after the page must not change what anything is taken for.
    const roles = (page) => page.$$eval("body *", (els) => els.map((e) => [...e.classList].filter((c) => c.startsWith("soty-") && c !== "soty-lens").sort().join(" ")));
    await Promise.all(["home", "user", "artist"].map(async (name) => {
      const [a, b] = await Promise.all([open([me], { page: name }), open([me], { page: name, late: true })]);
      await b.page.waitForTimeout(500);
      assert.deepEqual(await roles(b.page), await roles(a.page), `${name} differs with a late stylesheet`);
      await a.ctx.close(); await b.ctx.close();
    }));
  },
  "artwork": async () => {
    // The artwork shows even when something paints a colour on <html>.
    {
      const { ctx, page } = await open([me]);
      await page.addStyleTag({ content: "html{background:#202225}" });
      const corner = () => page.screenshot({ clip: { x: 0, y: 200, width: 120, height: 120 } });
      const shown = await corner();
      await page.addStyleTag({ content: "#soty-backdrop{display:none}" });
      assert(!shown.equals(await corner()), "artwork backdrop is covered");
      await ctx.close();
    }
  },
  "reduced transparency": async () => {
    // Windows with transparency effects off: the popup's switches decide, not the system.
    {
      const { ctx, page } = await open([me]);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
      const seen = await page.evaluate(() => ({
        reduced: matchMedia("(prefers-reduced-transparency: reduce)").matches,
        backdrop: getComputedStyle(document.getElementById("soty-backdrop")).display,
        glass: getComputedStyle(document.documentElement).getPropertyValue("--soty-glass").trim(),
      }));
      assert.deepEqual(seen, { reduced: true, backdrop: "block", glass: "rgb(30 30 32 / .46)" });
      await ctx.close();
    }
  },
  "glass": async () => {
    // Glass: the filter is attached, really bends the page, and goes away with its switch.
    for (const theme of ["dark", ""]) {
      const { ctx, page } = await open([me], { page: "home", theme });
      await page.evaluate(() => {
        const drop = document.createElement("div");
        drop.className = "drop";
        drop.innerHTML = "<a>Critic score</a><a>User score</a><a>Release date</a>";
        Object.assign(drop.style, { left: "330px", top: "440px" });
        document.body.append(drop);
        scrollTo(0, 290);
      });
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${out}/glass${theme ? "" : "-light"}.png`, clip: { x: 80, y: 0, width: 1000, height: 420 } });
      const clip = { x: 440, y: 0, width: 720, height: 54 };
      const bent = await page.screenshot({ clip });
      assert.equal(await page.$eval(".soty-nav", (e) => Math.round(e.getBoundingClientRect().top)), 8, "bar stays on screen");
      assert.match(await page.$eval(".soty-nav", (e) => getComputedStyle(e, "::before").backdropFilter), /soty-lens/);
      await page.$eval(".soty-nav", (e) => e.style.setProperty("--soty-lens", "blur(0)"));
      await page.waitForTimeout(200);
      assert(!bent.equals(await page.screenshot({ clip })), "lens changes the pixels");
      await ctx.close();
    }
  },
  "with DontInfluenceMe": async () => {
    for (const order of [[me, dim], [dim, me]]) {
      const { ctx, page } = await open(order);
      assert((await vis(page, HIDDEN)).every((v) => v === "hidden"), "everything hidden stays hidden");
      assert.equal(await page.$eval(".mustHearButton", (e) => getComputedStyle(e).display), "none");
      const lefts = await page.$$eval(".numReviews", (els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
      assert.equal(new Set(lefts).size, 1, "spacing does not hint at the score's length");
      await page.screenshot({ path: `${out}/with-dontinfluenceme.png` });
      let worker = ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
      const set = async (v) => { await worker.evaluate((v) => chrome.storage.sync.set({ enabled: v }), v); await page.waitForTimeout(300); };
      await set(false);
      assert((await vis(page, HIDDEN)).every((v) => v === "visible"), "scores come back live");
      assert.equal(await text(page, ".albumUserScore"), "93.9");
      assert.notEqual(await page.$eval(".mustHearButton", (e) => getComputedStyle(e).display), "none");
      await set(true);
      assert((await vis(page, HIDDEN)).every((v) => v === "hidden"), "and hide again live");
      assert(await page.evaluate(() => document.documentElement.classList.contains("soty-on")), "own switch is independent");
      assert.deepEqual(page.errors, []);
      await ctx.close();
    }
  },
  "live markup": async () => {
    // Each of these looked wrong on the live site.
    for (const [suffix, theme] of [["", "dark"], ["-light", ""]]) {
      const { ctx, page } = await open([me], { page: "live", theme });
      await page.evaluate(() => document.querySelector(".overlay").classList.add("show"));
      const wrong = await page.evaluate((light) => {
        const $ = (s) => document.querySelector(s), css = (s, p) => getComputedStyle($(s), p);
        const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
        const lum = (s, k = "color") => rgb(css(s)[k]).reduce((a, b) => a + b) / 3;
        const same = (a, b) => css(a).color === css(b).color;
        return [
          Math.abs(lum(".footerColumn a") - lum(".footer", "backgroundColor")) < 100 && "footer links unreadable",
          $(".overlay").classList.contains("soty-menu") && "dimmed layer taken for a menu",
          css(".overlay .content").backgroundColor === "rgba(0, 0, 0, 0)" && "dialog lost its panel",
          css(".overlay .find").backgroundColor === "rgba(0, 0, 0, 0)" && "box in a dialog vanished",
          css(".overlay .content").backgroundColor.startsWith("rgba") && "dialog is see-through",
          css(".albumListCover img").objectFit !== "cover" && "small artwork does not fill its box",
          css(".ui-autocomplete .year").color === "rgb(114, 118, 125)" && "faint year in suggestions",
          css(".mobileSubSelect .selected").color !== css(".selectBox.selected").color && "chosen half is dim",
          $(".listsBadge").matches(".soty-menu, .soty-button") && "badge looks like a button",
          !$(".ui-autocomplete").classList.contains("soty-menu") && "search suggestions are not a menu",
          !$(".menuDrop ul").classList.contains("soty-menu") && "closed dropdown is not a menu",
          css(".albumTopBox.cover").overflow === "clip" && "cover shadow is cut off",
          css(".albumListCover").overflow !== "clip" && "ribbon not clipped",
          (([r, , b]) => b > r + 40)(rgb(css(".byline").color)) && "site link colour kept on a byline",
          css("a.named").color !== "rgb(86, 189, 242)" && "personal name colour lost",
          css(".albumReviewRow img").borderRadius === "0px" && "review cover is square",
          css(".newsBlock img").borderRadius !== "8px" && "news photo is square",
          !same(".selectBox a", ".selectBox:not(.selected)") && "tab links brighter than tabs",
          css(".accentButton").backgroundColor === "rgb(91, 91, 214)" && "violet button",
          css(".popularButton span").backgroundColor !== "rgba(0, 0, 0, 0)" && "solid pink badge",
          css(".listItem.selected").color !== css(".selectBox.selected").color && "selected item is dim",
          $(".sectionHeading a").textContent !== "Recent 2026 Year End Lists" && "capitals in a heading",
          $(".named.sectionHeading").textContent !== "R&B by MF DOOM" && "a name was changed",
          $(".footerColumn strong").textContent !== "Site Details" && "capitals in the footer",
          Math.abs($(".text.first").getBoundingClientRect().left - $(".text.second").getBoundingClientRect().left) > 1 && "score text not aligned",
        ].filter(Boolean);
      }, !theme);
      assert.deepEqual(wrong, [], `live${suffix}`);
      assert.deepEqual(page.errors, []);
      await page.screenshot({ path: `${out}/live-dialog${suffix}.png` });
      await page.evaluate(() => document.querySelector(".overlay").classList.remove("show"));
      await page.focus(".search input");
      assert(await page.$eval(".search input", (e) => parseFloat(getComputedStyle(e).outlineOffset) < 0), "focus ring is cut off");
      await page.screenshot({ path: `${out}/live${suffix}.png`, fullPage: true });
      // The phone layout: scores still line up, and the open menu's header is solid.
      await page.setViewportSize({ width: 390, height: 800 });
      assert(await page.evaluate(() => {
        const [a, b] = [".text.first", ".text.second"].map((s) => document.querySelector(s).getBoundingClientRect().left);
        return Math.abs(a - b) < 2;
      }), "score text not aligned on a phone");
      await page.evaluate(() => document.querySelector(".header").classList.add("navOpen"));
      await page.waitForTimeout(300);
      assert(await page.evaluate(() => {
        const bg = (s) => getComputedStyle(document.querySelector(s)).backgroundColor;
        return !bg(".header").startsWith("rgba") && !document.querySelector(".searchContainer").classList.contains("soty-menu");
      }), "page shows through the phone menu");
      await page.screenshot({ path: `${out}/live-phone${suffix}.png` });
      await ctx.close();
    }
    // Nothing that gives a score away, in either load order; covers stay.
    for (const order of [[me, dim], [dim, me]]) {
      const { ctx, page } = await open(order, { page: "live" });
      const seen = await page.$$eval(".albumListScoreContainer, .albumListScoreContainer *, .artistCriticScore, .artistUserScore, .artistCriticScoreBox .ratingBar, .artistUserScoreBox .ratingBar, .userReviewScoreBox :is(.albumCriticScore, .ratingBar, .green)",
        (els) => els.filter((e) => getComputedStyle(e).visibility !== "hidden").map((e) => e.className));
      assert.deepEqual(seen, [], "scores shown while hiding");
      assert.deepEqual(await page.evaluate(() => [
        getComputedStyle(document.querySelector(".albumListCover")).display,
        getComputedStyle(document.querySelector(".albumListCover"), "::before").display,
        getComputedStyle(document.querySelector("div.mustHear:not(.albumListCover)")).display,
      ]), ["block", "none", "none"], "must hear hides the ribbon, not the cover");
      await ctx.close();
    }
  },
  "popup": async () => {
    // Popup switches apply live and undo cleanly.
    const { ctx, page } = await open([me]);
    const id = require("crypto").createHash("sha256").update(me, process.platform === "win32" ? "utf16le" : "utf8").digest("hex").slice(0, 32).replace(/./g, (x) => String.fromCharCode(97 + parseInt(x, 16)));
    const popup = await ctx.newPage();
    await popup.setViewportSize({ width: 288, height: 350 });
    await popup.goto(`chrome-extension://${id}/popup.html`);
    await popup.waitForTimeout(200);
    await popup.screenshot({ path: `${out}/popup.png` });
    await popup.click('[data-key="decimals"]');
    await page.bringToFront(); await page.waitForTimeout(300);
    assert.equal(await text(page, ".albumUserScore"), "94");
    await popup.click('[data-key="decimals"]');
    await popup.click('[data-key="enabled"]');
    await page.waitForTimeout(300);
    assert.equal(await text(page, ".albumUserScore"), "94");
    assert.equal(await page.$("#soty-backdrop, #soty-lenses"), null);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(32, 34, 37)");
    await ctx.close();
  },
};

(async () => {
  const queue = Object.entries(SECTIONS).filter(([name]) => !only || name === only);
  assert(queue.length, `no section called ${only}`);
  const worker = async () => {
    for (let next; (next = queue.shift());) {
      await next[1]().catch((e) => { console.error(`failed: ${next[0]}`, e.actual ?? ""); throw e; });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log("all checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
