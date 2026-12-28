(() => {
  const root = document.documentElement;
  const SCORES = ".albumCriticScore, .albumUserScore, .artistCriticScore, .artistUserScore";
  const originals = new Map(); // text node -> the rounded score the site printed
  let settings = null;

  const on = (key) => Boolean(settings && settings.enabled && settings[key]);

  function color(value) {
    const m = (value.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number);
    return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1];
  }

  // ---- Theme: follow whatever the site itself is showing ----

  // Runs fn against the stock page: our styles are off, and nothing paints in between.
  function measureStock(fn) {
    const had = [...root.classList].filter((c) => c.startsWith("soty-"));
    root.classList.remove(...had);
    root.classList.add("soty-measure");
    try {
      return fn();
    } finally {
      root.classList.remove("soty-measure");
      root.classList.add(...had);
    }
  }

  let siteBg = [255, 255, 255];

  function siteIsDark() {
    let dark = false;
    for (const el of [document.body, root]) {
      const c = color(getComputedStyle(el).backgroundColor);
      if (c[3] === 0) continue;
      // In light mode the page proper is white on an off-white body; judge everything by the page.
      const page = document.getElementById("centerContent");
      const p = page && color(getComputedStyle(page).backgroundColor);
      siteBg = p && p[3] > 0.5 ? p : c;
      dark = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] < 128;
      break;
    }
    return dark;
  }

  function applyTheme() {
    if (!document.body) return;
    const dark = measureStock(siteIsDark);
    if (root.classList.contains("soty-dark") !== dark) root.classList.toggle("soty-dark", dark);
    if (root.classList.contains("soty-light") === dark) root.classList.toggle("soty-light", !dark);
  }

  // ---- Scores ----

  // The site prints a rounded score and keeps the precise one in a tooltip next to it.
  function preciseScore(el) {
    for (const node of [el, ...el.querySelectorAll("[title]")]) {
      const t = (node.getAttribute("title") || "").trim();
      if (/^\d{1,3}\.\d+$/.test(t)) return String(Math.round(Number(t) * 100) / 100);
    }
    return null;
  }

  function scoreText(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (/^\s*\d{1,3}(\.\d+)?\s*$/.test(walker.currentNode.data)) return walker.currentNode;
    }
    return null;
  }

  // Everything here stays inside the score element, so an extension that hides the
  // element (DontInfluenceMe) hides the decimals with it.
  function applyScores() {
    document.querySelectorAll(SCORES).forEach((el) => {
      if (el.querySelector("input, select, textarea")) return;
      const text = scoreText(el);
      if (!text) return;

      const precise = preciseScore(el);
      el.classList.toggle("soty-precise", Boolean(on("decimals") && precise));
      if (on("decimals") && precise) {
        if (!originals.has(text)) originals.set(text, text.data);
        if (text.data !== precise) text.data = precise;
      } else if (originals.has(text)) {
        text.data = originals.get(text);
        originals.delete(text);
      }

      // The site gives the number a fixed-width cell; let it grow so 100.25 doesn't hit the text beside it.
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const w = n.getBoundingClientRect().width;
        if (w > 130 && !n.classList.contains("soty-score-cell")) break;
        n.classList.add("soty-score-cell");
      }
    });
  }

  // ---- Headings the site types in capitals, which css can't undo ----

  const TYPED = /\b(YEAR|END|LISTS|LINKS|NEW|RELEASES|BY|GENRE|ALBUMS|ARTISTS|MORE|SITE|DETAILS)\b|\bUSERS'/g;
  const typed = new Map(); // text node -> what the site printed

  function applyHeadings() {
    if (!on("site")) {
      typed.forEach((was, text) => (text.data = was));
      return typed.clear();
    }
    document.querySelectorAll(".sectionHeading, .footerColumn strong").forEach((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode;
        const calm = text.data.replace(TYPED, (w) => (w === "BY" ? "by" : w[0] + w.slice(1).toLowerCase()));
        if (calm === text.data) continue;
        typed.set(text, text.data);
        text.data = calm;
      }
    });
  }

  // ---- Every page: work out what each element is from how the site draws it ----

  // Scores keep the site's own colours and are left to DontInfluenceMe.
  const HANDS_OFF = `${SCORES}, .trackRating, .albumReviewRating, .albumReviewRatingBar, .ratingBlock, .ratingBar, .mustHearButton, .mustHear, [data-dim]`;
  const SKIP = /^(SCRIPT|STYLE|LINK|META|IFRAME|VIDEO|CANVAS|BR|svg|path)$/;
  const seen = new WeakSet();

  const neutral = (c) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) < 16;
  const neutralLine = (c) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) < 40;
  const ink = (cs) => color(cs.color);
  const near3 = (a, b, by = 40) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) < by;
  const isDark = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] < 128;
  const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 12;

  // Covers laid edge to edge (list collages) stay square.
  function tiled(img) {
    const cell = img.closest("a") || img;
    const r = img.getBoundingClientRect();
    return [cell.previousElementSibling, cell.nextElementSibling].some((n) => {
      const other = n && (n.tagName === "IMG" ? n : n.querySelector("img"));
      if (!other) return false;
      const o = other.getBoundingClientRect();
      return Math.abs(o.left - r.right) < 2 || Math.abs(o.right - r.left) < 2;
    });
  }

  function imageRole(img) {
    const { width, height } = img.getBoundingClientRect();
    // Photos beside news stories.
    if (width >= 90 && width <= 460 && width > height * 1.2 && width < height * 2.4 && img.closest("#centerContent a") && !tiled(img)) return "soty-photo";
    if (width < 28 || Math.abs(width - height) > width * 0.12) return null;
    // Artist photos, avatars and logos the site already draws as circles.
    for (let n = img, i = 0; n && i < 3; n = n.parentElement, i++) {
      const { borderTopLeftRadius: r } = getComputedStyle(n);
      if (n.getBoundingClientRect().width < width * 1.1 && (r.endsWith("%") ? parseFloat(r) >= 40 : parseFloat(r) >= width * 0.4)) return null;
    }
    const link = img.closest("a[href]");
    const href = link ? link.getAttribute("href") : "";
    // Album first: covers beside reviews link to /user/<name>/album/<id>.
    if (/\/album\//.test(href) || /\/albums?\//.test(img.src)) return tiled(img) ? null : width < 90 ? "soty-cover-small" : "soty-cover";
    if (/\/user\//.test(href) || /\/(user|avatar)s?\//.test(img.src)) return width <= 220 ? "soty-avatar" : null;
    if (width >= 140 && !tiled(img)) return "soty-cover"; // artist photos
    return null;
  }

  // The site's own names for its buttons and chips. Going by shape alone also catches score
  // panels, comment boxes and notices that happen to hold a few words.
  const BUTTON = /(^|\s)(\w*[bB]utton|follow|following|followsYou|toggle|subSelectBox|pageSelect|pageSelectSmall|vibe|tag|smallBottomLink|loginSubmit|fbShare|twitterShare|viewMoreDiscussion|commentButtonDesktop|commentButtonMobile)(\s|$)/;
  const NOT_BUTTON = ".summaryButton, .moreButton, .dotDropMenuButton, .mustHearButton, .profileNav *";

  function looksLikeButton(el, cs, filled) {
    if (el.matches(NOT_BUTTON)) return false;
    const outlined = ["Top", "Right", "Bottom", "Left"].every((s) => parseFloat(cs[`border${s}Width`]) > 0);
    if (!filled && !outlined) return false; // includes the bare icon buttons beside headings
    if (el.tagName === "BUTTON" || (el.tagName === "INPUT" && /^(submit|button)$/.test(el.type))) return true;
    return /^(A|DIV|SPAN|LI)$/.test(el.tagName) && BUTTON.test(el.className) && el.textContent.trim().length < 40;
  }

  const frames = new Set();

  const plainBg = (el) => {
    const c = color(getComputedStyle(el).backgroundColor);
    return c[3] > 0.5 && neutral(c);
  };

  function backing(el) {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const bg = color(getComputedStyle(n).backgroundColor);
      if (bg[3] > 0.5) return { el: n, bg };
    }
    return null;
  }

  // The ribbon and rank badges on a cover sit in a wrapper of the same size: round that too.
  // Only where there is one, since clipping also cuts off the cover's shadow.
  const ON_COVER = ".mustHear, [class*='Rank'], [class*='rank'], [class*='Badge']";
  function clipWrappers(img) {
    const r = img.getBoundingClientRect();
    const out = [];
    for (let n = img.parentElement, i = 0; n && i < 3; n = n.parentElement, i++) {
      const o = n.getBoundingClientRect();
      if (Math.abs(o.width - r.width) > 4 || Math.abs(o.height - r.height) > 6) break;
      if (n.querySelector(".dotDropMenu, .menu")) break; // the "..." menu opens out of the cover
      if (n.matches(ON_COVER) || n.querySelector(ON_COVER)) out.push(n);
    }
    return out;
  }

  // A dimmed layer over the whole window. A closed one has no size, but still says it fills the page.
  const scrims = new WeakSet();
  function isScrim(el, cs) {
    if (cs.position !== "fixed") return false;
    const { width, height } = el.getBoundingClientRect();
    if (width) return width > innerWidth * 0.95 && height > innerHeight * 0.95;
    return (cs.width === "100%" && cs.height === "100%") || ["top", "right", "bottom", "left"].every((s) => cs[s] === "0px");
  }
  const inScrim = (el) => {
    for (let n = el.parentElement; n; n = n.parentElement) if (scrims.has(n)) return true;
    return false;
  };

  const panels = new WeakSet(); // panels that take our colour instead of the site's

  function rolesFor(el) {
    // The yearly banner has its own colours and typeface.
    if (el.closest(".headerYearEnd")) return el.matches(".headerYearEnd") ? ["soty-round"] : [];
    const cs = getComputedStyle(el);
    const roles = [];
    // Only swap the site's text faces; icons and one-off display fonts keep theirs.
    if (/^["']?(open sans|roboto|arial|helvetica|sans-serif|system-ui)/i.test(cs.fontFamily)) roles.push("soty-type");
    if (el.tagName === "IMG") {
      const role = imageRole(el);
      return role ? [role] : [];
    }
    const bg = color(cs.backgroundColor);
    const filled = bg[3] > 0.5;
    const box = el.getBoundingClientRect();
    if (filled && box.height >= 2 && box.height <= 6 && box.width >= 8 && box.width <= 160) roles.push("soty-bar");
    if (el.closest(HANDS_OFF)) return roles;

    if (cs.textTransform === "uppercase" && el.tagName !== "I") {
      roles.push(parseInt(cs.fontWeight) >= 600 && el.textContent.trim().length < 60 ? "soty-heading" : "soty-caps");
    }
    // Labels the site leaves almost the same colour as the page.
    const behind = filled ? null : backing(el);
    if (!filled && neutral(ink(cs)) && near3(ink(cs), (behind || { bg: siteBg }).bg, isDark(siteBg) ? 40 : 80) && el.childElementCount < 4 && el.textContent.trim()) roles.push("soty-faint");
    // White text on a dark panel that turns light (the footer on the light theme), or the reverse.
    if (behind && panels.has(behind.el) && neutral(ink(cs)) && isDark(behind.bg) !== isDark(siteBg) && isDark(ink(cs)) === isDark(siteBg)) roles.push("soty-ink");
    // Blue and violet links take the accent; people's chosen name colours, set on the link itself, are theirs.
    const [red, green, blue] = ink(cs);
    if (blue > red + 40 && blue >= green && !el.closest('a[href*="/user/"][style*="color"]')) {
      roles.push(el.closest("a") ? "soty-link" : "soty-quiet");
    }
    const plain = filled && neutral(bg) && cs.backgroundImage === "none";
    const inTable = /^(TR|TD|TH|TBODY|THEAD|TABLE)$/.test(el.tagName);

    if (["Top", "Right", "Bottom", "Left"].some((s) => {
      const w = parseFloat(cs[`border${s}Width`]);
      return w > 0 && w <= 2 && neutralLine(color(cs[`border${s}Color`]));
    })) roles.push("soty-lined");

    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !/^(submit|button|checkbox|radio|range|file|image)$/.test(el.type)) {
      // A see-through field sits in a pill the site draws around it; only fill the ones with their own box.
      if (filled || parseFloat(cs.borderTopWidth) > 0) roles.push("soty-field");
      if (parseFloat(cs.borderTopLeftRadius) > 10) roles.push("soty-pill");
    } else if (looksLikeButton(el, cs, filled)) {
      roles.push("soty-button");
      // The site's one violet button joins the rest; brand colours stay.
      if (!filled || plain || (bg[2] > bg[0] + 40 && bg[2] > bg[1] + 40)) roles.push("soty-button-plain");
    } else if (isScrim(el, cs)) {
      scrims.add(el);
    } else if (el.matches(".searchContainer")) {
      // The phone menu's search pill is drawn by the field inside it.
      roles.push("soty-base");
    } else if (plain && /^(absolute|fixed)$/.test(cs.position)) {
      // Counts and labels pinned to a cover are not menus; a closed menu has no height yet.
      if (cs.zIndex !== "auto" && !(box.height > 0 && box.height < 32)) roles.push("soty-menu");
    } else if (el.matches(".ui-autocomplete")) {
      roles.push("soty-menu");
    } else if (plain && near(bg, siteBg)) {
      const under = backing(el);
      if (inScrim(el)) roles.push("soty-surface", "soty-round-small");
      else if (under && !near(under.bg, siteBg)) {
        // Page-coloured cards on a grey column (the sidebar): the cards become panels, the column goes.
        roles.push("soty-surface", "soty-round");
        frames.add(under.el);
      } else if (cs.position === "static" || cs.position === "relative") roles.push("soty-base");
    } else if (plain) {
      roles.push("soty-surface");
      const touches = (n) => {
        if (!n) return false;
        const o = n.getBoundingClientRect();
        return o.height > 0 && o.width > 0 && (Math.abs(o.top - box.bottom) < 2 || Math.abs(o.bottom - box.top) < 2) && plainBg(n);
      };
      const stacked = touches(el.previousElementSibling) || touches(el.nextElementSibling);
      const shaped = parseFloat(cs.borderTopLeftRadius) >= 6 || parseFloat(cs.borderBottomLeftRadius) >= 6;
      if (!inTable && !stacked && !shaped && box.width < innerWidth * 0.95) roles.push(box.height < 60 ? "soty-round-small" : "soty-round");
    } else if (filled && !neutral(bg) && box.width > 200 && box.height > 40 && box.width < innerWidth * 0.95) {
      if (parseFloat(cs.borderTopLeftRadius) < 10) roles.push("soty-round");
    }
    if (roles.includes("soty-surface")) {
      panels.add(el);
      // The dialog itself stays solid, whatever panel the site keeps it in.
      if (scrims.has(el.parentElement)) roles.push("soty-dialog");
    }
    return roles;
  }

  function scan() {
    if (!on("site")) return;
    const fresh = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT, (n) =>
      n.id === "soty-backdrop" || SKIP.test(n.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
    while (walker.nextNode()) {
      const el = walker.currentNode;
      if (seen.has(el)) continue;
      // An image has no size to judge until it has loaded; the load listener comes back for it.
      if (el.tagName === "IMG" && !el.complete) continue;
      seen.add(el);
      fresh.push(el);
    }
    if (!fresh.length) return;
    const clips = [];
    const roles = measureStock(() => fresh.map((el) => {
      const found = rolesFor(el);
      if (found.includes("soty-cover")) clips.push(...clipWrappers(el));
      return found;
    }));
    fresh.forEach((el, i) => roles[i].length && el.classList.add(...roles[i]));
    clips.forEach((el) => el.classList.add("soty-clip"));
    frames.forEach((el) => {
      el.classList.remove("soty-surface", "soty-round", "soty-round-small");
      el.classList.add("soty-frame");
    });
    frames.clear();
  }

  // ---- Liquid glass: bend what is behind the edges of bars and menus ----

  const SVG = "http://www.w3.org/2000/svg";
  const lenses = new Map(); // element -> its <filter>
  const BEND = 44;

  function svg(name, attrs, ...children) {
    const el = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.append(...children);
    return el;
  }

  // Red and green say how far to shift each pixel sideways and up or down; 128 is no shift.
  // Only a rim is shifted, more so towards the edge, like the curved edge of a thick lens.
  function lensMap(w, h, radius) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(w, h);
    const rad = Math.min(radius, w / 2, h / 2);
    const rim = Math.min(18, h / 2, w / 2);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2;
        const qx = Math.abs(px) - (w / 2 - rad), qy = Math.abs(py) - (h / 2 - rad);
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
        const len = Math.hypot(ox, oy);
        const depth = rad - len - Math.min(Math.max(qx, qy), 0);
        const amount = depth <= 0 ? 1 : depth >= rim ? 0 : (1 - depth / rim) ** 2;
        const nx = len ? ox / len : qx > qy ? 1 : 0, ny = len ? oy / len : qx > qy ? 0 : 1;
        const i = (y * w + x) * 4;
        image.data[i] = 128 - Math.sign(px) * nx * amount * 127;
        image.data[i + 1] = 128 - Math.sign(py) * ny * amount * 127;
        image.data[i + 2] = 128;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }

  const resized = new ResizeObserver((entries) => entries.forEach(({ target }) => shapeLens(target)));

  function shapeLens(el) {
    const filter = lenses.get(el);
    if (!filter) return;
    // The bar's glass is a capsule around its links (see .soty-nav::before).
    const pill = el.classList.contains("soty-nav");
    const half = parseFloat(el.style.getPropertyValue("--soty-half")) || Infinity;
    const w = Math.round(pill ? Math.min(el.offsetWidth - 16, half * 2) : el.offsetWidth), h = el.offsetHeight;
    if (w < 20 || h < 20 || w * h > 1.5e6) return el.style.removeProperty("--soty-lens");
    const size = { x: 0, y: 0, width: w, height: h };
    for (const [k, v] of Object.entries(size)) filter.setAttribute(k, v);
    filter.replaceChildren(
      // The plain base means a page that blocks the map gets ordinary glass, not a skewed one.
      svg("feFlood", { "flood-color": "rgb(128,128,128)", result: "flat" }),
      svg("feImage", { ...size, href: lensMap(w, h, pill ? 24 : 16), preserveAspectRatio: "none", result: "map" }),
      svg("feMerge", { result: "shift" }, svg("feMergeNode", { in: "flat" }), svg("feMergeNode", { in: "map" })),
      svg("feDisplacementMap", { in: "SourceGraphic", in2: "shift", scale: BEND, xChannelSelector: "R", yChannelSelector: "G" }),
    );
    el.style.setProperty("--soty-lens", `url(#${filter.id})`);
  }

  function applyGlass() {
    let defs = document.getElementById("soty-lenses");
    if (!on("glass")) {
      lenses.forEach((_, el) => {
        resized.unobserve(el);
        el.style.removeProperty("--soty-lens");
      });
      lenses.clear();
      if (defs) defs.remove();
      return;
    }
    lenses.forEach((filter, el) => {
      if (el.isConnected) return;
      resized.unobserve(el);
      filter.remove();
      lenses.delete(el);
    });
    document.querySelectorAll(".soty-nav, .soty-menu").forEach((el) => {
      if (lenses.has(el)) return;
      if (!defs) {
        defs = svg("svg", { id: "soty-lenses", width: 0, height: 0, "aria-hidden": "true" });
        defs.style.position = "absolute";
        document.body.append(defs);
      }
      const filter = svg("filter", {
        id: `soty-lens-${Math.random().toString(36).slice(2)}`,
        filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB",
      });
      defs.append(filter);
      lenses.set(el, filter);
      resized.observe(el); // reports once straight away, and again when a closed menu opens
    });
  }

  // ---- Artwork backdrop ----

  function coverUrl() {
    const img = document.querySelector(".albumTopBox.cover img, .albumTopBox img");
    const src = img && (img.currentSrc || img.src);
    if (src && /^https?:/.test(src)) return src;
    const meta = document.querySelector('meta[property="og:image"]');
    return meta && /^https?:/.test(meta.content) ? meta.content : null;
  }

  function applyBackdrop() {
    let el = document.getElementById("soty-backdrop");
    const box = document.querySelector(".albumTopBox") ||
      (location.pathname.startsWith("/artist/") ? document.querySelector("h1, .artistHeadline") : null);
    const url = on("backdrop") && box ? coverUrl() : null;
    if (!url) {
      if (el) el.remove();
      document.querySelectorAll(".soty-clear").forEach((n) => n.classList.remove("soty-clear"));
      return;
    }
    if (!el) {
      el = document.createElement("div");
      el.id = "soty-backdrop";
      el.setAttribute("aria-hidden", "true");
      el.append(document.createElement("div"));
      document.body.prepend(el);
    }
    const image = `url(${JSON.stringify(url)})`;
    if (el.dataset.url !== url) {
      el.dataset.url = url;
      el.firstChild.style.backgroundImage = image;
    }
    // Wrappers around the header would otherwise paint over the backdrop.
    for (let n = box.parentElement; n && n !== document.body; n = n.parentElement) n.classList.add("soty-clear");
  }

  // ---- Navigation strip: the full-width row of links under the logo ----

  function findNav() {
    for (const el of document.querySelectorAll("header, nav, div, ul")) {
      const r = el.getBoundingClientRect();
      if (r.width < innerWidth * 0.9 || r.height < 28 || r.height > 70 || r.top + scrollY > 160) continue;
      if (el.querySelector("input") || el.querySelectorAll("a").length < 4 || !plainBg(el)) continue;
      return el;
    }
    return null;
  }

  // Width of the links, so the capsule hugs them and not the whole window.
  function fitNav(nav) {
    const cells = nav.querySelectorAll(".navBlock").length ? nav.querySelectorAll(".navBlock") : nav.querySelectorAll("a");
    const row = nav.getBoundingClientRect();
    const boxes = [...cells].map((c) => c.getBoundingClientRect()).filter((r) => r.width && r.top < row.bottom);
    if (!boxes.length) return;
    const middle = row.left + row.width / 2;
    const half = Math.max(middle - Math.min(...boxes.map((r) => r.left)), Math.max(...boxes.map((r) => r.right)) - middle);
    const value = `${Math.round(half) + 4}px`;
    if (nav.style.getPropertyValue("--soty-half") === value) return;
    nav.style.setProperty("--soty-half", value);
    shapeLens(nav);
  }

  function markNav() {
    const known = document.querySelector(".soty-nav");
    if (known) return fitNav(known);
    const nav = measureStock(findNav);
    if (!nav) return;
    nav.classList.add("soty-nav");
    fitNav(nav);
    // Keep the capsule on screen: pin the outermost block that has the page to travel down.
    let host = nav;
    while (host.parentElement && host.parentElement !== document.body && host.parentElement.offsetHeight < innerHeight) host = host.parentElement;
    if (getComputedStyle(host).position === "fixed") return;
    const above = nav.getBoundingClientRect().top - host.getBoundingClientRect().top;
    host.classList.add("soty-nav-host");
    host.style.setProperty("--soty-stick", `${Math.round(8 - above)}px`);
  }

  // ---- Wiring ----

  // Everything below is measured from the site's own styles, so wait until they are in.
  let styled = false;
  function siteStyled() {
    if (styled) return true;
    const sheets = [...document.querySelectorAll('link[rel~="stylesheet"]')];
    styled = document.readyState === "complete" ||
      ((sheets.length > 0 || document.readyState !== "loading") && sheets.every((l) => l.sheet));
    return styled;
  }

  function render() {
    if (!settings) return;
    root.classList.toggle("soty-on", settings.enabled);
    for (const o of SOTY_OPTIONS) root.classList.toggle(`soty-${o.key}`, on(o.key));
    if (!document.body || !siteStyled()) return;
    applyTheme();
    applyScores();
    applyHeadings();
    markNav();
    scan();
    applyGlass();
    applyBackdrop();
  }

  let queued = false;
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      render();
    });
  }

  function load() {
    chrome.storage.sync.get(SOTY_DEFAULTS, (s) => {
      settings = s;
      render();
    });
  }
  load();
  chrome.storage.onChanged.addListener((_, area) => area === "sync" && load());

  const ours = (n) => n.nodeType !== 1 || /^soty-/.test(n.id);
  const watcher = new MutationObserver((mutations) => {
    if (mutations.some((m) => [...m.addedNodes].some((n) => !ours(n)))) queue();
  });
  watcher.observe(root, { childList: true, subtree: true });

  document.addEventListener("DOMContentLoaded", () => {
    render();
    // The site's own theme switch.
    new MutationObserver(() => siteStyled() && applyTheme()).observe(document.body, { attributes: true, attributeFilter: ["class", "style"] });
  });
  // Stylesheets can arrive after the body does, and decide the theme.
  document.addEventListener("load", (e) => /^(LINK|IMG)$/.test(e.target.nodeName) && queue(), true);
  addEventListener("load", queue);
  addEventListener("resize", queue);
  document.fonts.addEventListener("loadingdone", queue); // the capsule is fitted to the text
})();
