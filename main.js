// Server Project: scroll drives one 3D scene (scene.js); this file owns the words, the app tiles,
// the sheet an app opens into, and the calendar. Without WebGL or with reduced motion the page is still.
const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const still = !root.classList.contains("live");

const story = $(".story"), stage = $(".stage"), nav = $(".nav");
const tiles = $$(".tile"), ids = tiles.map((t) => t.dataset.app), index = new Map(ids.map((id, i) => [id, i]));
// where the story rests, in screens from its top
const REST = { top: 0, apps: 1.95, inside: 3.95 };
let scene = null, run = () => {};   // run: starts or rests the 3D scene
const phone = matchMedia("(max-width: 760px), (max-aspect-ratio: 17/20)");

/** A spring as a CSS easing. `bounce` 0 is critically damped. */
function spring(bounce = 0.12, steps = 40) {
  const z = 1 - bounce, w = 9.5, wd = w * Math.sqrt(1 - z * z) || 1e-6, pts = [];
  for (let i = 0; i <= steps; i++) { const t = i / steps; pts.push((1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))).toFixed(4)); }
  pts[steps] = "1";
  return `linear(${pts.join()})`;
}
const EASE = CSS.supports("transition-timing-function", "linear(0, 1)") ? { open: spring(0.2), close: spring(0) } : { open: "cubic-bezier(.2,1.1,.3,1)", close: "cubic-bezier(.2,.8,.2,1)" };

// ------------------------------------------------------------------ the sheet
const sheet = $("#sheet"), cover = $(".cover"), pages = new Map($$(".app", sheet).map((a) => [a.dataset.app, a]));
let shown = null, moving = [], closing = false, lastFocus = null;

const tileRect = (id) => {
  const i = index.get(id);
  if (scene && story.getBoundingClientRect().bottom > innerHeight * 0.9) {
    const r = scene.rectOf(i), s = stage.getBoundingClientRect();
    if (r.width > 20) return { left: r.left + s.left, top: r.top + s.top, width: r.width, height: r.height };
  }
  const f = $(".face", tiles[i]).getBoundingClientRect();
  return f.bottom > 0 && f.top < innerHeight ? f : { left: innerWidth / 2 - 40, top: innerHeight / 2 - 40, width: 80, height: 80 };
};
/** The sheet, folded down to a rectangle somewhere else on the screen. */
function folded(rect) {
  cover.style.setProperty("--w", rect.width + "px");
  const w = sheet.offsetWidth, h = sheet.offsetHeight, L = (innerWidth - w) / 2, T = (innerHeight - h) / 2;
  const dx = rect.left + rect.width / 2 - (L + w / 2), dy = rect.top + rect.height / 2 - (T + h / 2);
  const x = Math.max(0, (w - rect.width) / 2), y = Math.max(0, (h - rect.height) / 2);
  return { transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(${y}px ${x}px round ${rect.width * 0.22}px)` };
}
const unfolded = () => ({ transform: "translate(0px, 0px)", clipPath: `inset(0px 0px round ${innerWidth <= 860 ? 0 : 30}px)` });

function show(id) {
  if (shown) { stopFilm(); pages.get(shown).hidden = true; }
  shown = id;
  const page = pages.get(id);
  page.hidden = false; page.scrollTop = 0; $(".words", page).scrollTop = 0;
  sheet.setAttribute("aria-label", tiles[index.get(id)].querySelector("b").textContent);
  cover.style.setProperty("--a", getComputedStyle(page).getPropertyValue("--a"));
  $("img", cover).src = $(".badge", page).src;
  return page;
}
function arrive(page, dir = 0) {
  if (still) return;
  const from = dir ? `translateX(${dir * 46}px)` : "translateY(26px)";
  [...$(".words", page).children].forEach((el, i) => el.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: "none" }], { duration: 460, delay: (dir ? 0 : 150) + i * 32, easing: EASE.close, fill: "backwards" }));
  $(".shot", page).animate([{ opacity: 0, transform: `translate(${dir * 14}%, 34%) rotateX(38deg) rotateY(-26deg) scale(.86)` }, { opacity: 1, offset: 0.4 }, {}], { duration: 820, delay: dir ? 0 : 90, easing: EASE.open, fill: "backwards" });
  $(".play", page).animate([{ opacity: 0, transform: "translateY(20px)" }, { opacity: 1, transform: "none" }], { duration: 400, delay: 380, easing: EASE.close, fill: "backwards" });
}

function open(id, rect = tileRect(id)) {
  if (!pages.has(id)) return;
  if (sheet.open && !closing) return void step(id);
  lastFocus = document.activeElement;
  const page = show(id);
  closing = false;
  moving.forEach((a) => a.cancel()); moving = [];
  if (!sheet.open) { sheet.showModal(); sheet.focus({ preventScroll: true }); }
  root.classList.add("locked");
  sheet.style.removeProperty("--dim");
  history.replaceState(null, "", "#" + id);
  if (still) return;
  scene?.open(index.get(id));
  moving = [
    sheet.animate([folded(rect), unfolded()], { duration: 720, easing: EASE.open }),
    cover.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 440 }),
  ];
  arrive(page);
}

function step(id, dir = Math.sign(index.get(id) - index.get(shown)) || 1) {
  const page = show(id);
  history.replaceState(null, "", "#" + id);
  scene?.open(index.get(id));
  arrive(page, dir);
}

function close() {
  if (!sheet.open || closing) return;
  stopFilm();
  const done = () => {
    closing = false; moving.forEach((a) => a.cancel()); moving = [];
    sheet.close(); root.classList.remove("locked"); pages.get(shown).hidden = true; shown = null;
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  };
  history.replaceState(null, "", location.pathname + location.search);
  if (still) return done();
  closing = true;
  // carry on from wherever the opening got to
  const now = getComputedStyle(sheet), from = { transform: now.transform === "none" ? "translate(0px, 0px)" : now.transform, clipPath: now.clipPath === "none" ? unfolded().clipPath : now.clipPath };
  const id = shown;
  scene?.open(-1);
  const f = $(".face", tiles[index.get(id)]).getBoundingClientRect(), onGrid = f.bottom > 0 && f.top < innerHeight && stageAt() > 0.9 && stageAt() < 2.9;
  const to = folded(onGrid || !scene ? f : tileRect(id));
  sheet.style.setProperty("--dim", 0);
  moving.forEach((a) => a.cancel());
  const main = sheet.animate([from, to], { duration: 420, easing: EASE.close, fill: "forwards" });
  moving = [main, cover.animate([{ opacity: 0 }, { opacity: 1, offset: 0.55 }, { opacity: 1 }], { duration: 420, fill: "forwards" })];
  main.finished.then(() => { if (closing) done(); }).catch(() => {});
}

function stopFilm() { const v = shown && $("video", pages.get(shown)); if (v) { v.pause(); v.remove(); } }
sheet.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
sheet.addEventListener("click", (e) => {
  if (e.target === sheet) return close();
  const b = e.target.closest("button");
  if (!b) return;
  if ("close" in b.dataset) close();
  else if (b.dataset.go) { const dir = +b.dataset.go; step(ids[(index.get(shown) + dir + ids.length) % ids.length], dir); }
  else if (b.dataset.film) {
    const v = Object.assign(document.createElement("video"), { src: b.dataset.film, controls: true, autoplay: true, playsInline: true });
    b.after(v); v.focus();
  }
});
sheet.addEventListener("keydown", (e) => {
  if (e.target.tagName === "VIDEO") return;
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const dir = e.key === "ArrowRight" ? 1 : -1; step(ids[(index.get(shown) + dir + ids.length) % ids.length], dir); }
});
sheet.addEventListener("pointermove", (e) => {
  const art = e.target.closest(".art"); if (!art || e.pointerType === "touch") return;
  const r = art.getBoundingClientRect();
  art.style.setProperty("--rx", ((e.clientX - r.left) / r.width - 0.5) * 2); art.style.setProperty("--ry", ((e.clientY - r.top) / r.height - 0.5) * 2);
});

// ------------------------------------------------------------------ the film: it grows out of whatever opened it
const cinema = $("#cinema");
let filmFrom = null;
const overFilm = (el) => {
  const f = el.getBoundingClientRect(), t = cinema.getBoundingClientRect();
  return `translate(${f.left + f.width / 2 - t.left - t.width / 2}px, ${f.top + f.height / 2 - t.top - t.height / 2}px) scale(${f.width / t.width})`;
};
function watch(from) {
  filmFrom = from;
  const v = Object.assign(document.createElement("video"), { src: from.href, poster: "assets/film.webp", controls: true, autoplay: true, playsInline: true });
  cinema.prepend(v);
  cinema.style.removeProperty("--dim");
  cinema.showModal(); v.focus();
  root.classList.add("locked"); run();
  if (!still) cinema.animate([{ transform: overFilm(from), opacity: 0.4 }, { opacity: 1, offset: 0.3 }, { transform: "none", opacity: 1 }], { duration: 620, easing: EASE.close });
}
async function unwatch() {
  const v = $("video", cinema); if (!v || cinema.dataset.going) return;
  v.pause();
  if (!still) {
    cinema.dataset.going = 1; cinema.style.setProperty("--dim", 0);
    await cinema.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: overFilm(filmFrom), opacity: 0 }], { duration: 380, easing: EASE.close, fill: "forwards" }).finished.catch(() => {});
    cinema.getAnimations().forEach((a) => a.cancel()); delete cinema.dataset.going;
  }
  cinema.close();
}
cinema.addEventListener("close", () => { $("video", cinema)?.remove(); root.classList.remove("locked"); run(); });   // also when the browser closes it itself
$$("[data-watch]").forEach((a) => a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); watch(a); }));
cinema.addEventListener("cancel", (e) => { e.preventDefault(); unwatch(); });
cinema.addEventListener("click", (e) => { if (e.target === cinema || e.target.closest("button")) unwatch(); });

// ------------------------------------------------------------------ tiles and filters
const grid = $(".grid");
for (const [i, t] of tiles.entries()) {
  t.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); scene?.press(i); open(ids[i]); });
  t.addEventListener("pointermove", (e) => {
    if (!scene || e.pointerType === "touch") return;
    const r = $(".face", t).getBoundingClientRect();
    scene.hover(i, clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1));
  });
  t.addEventListener("pointerleave", () => scene?.hover(-1));
  t.addEventListener("focus", () => { if (scene && t.matches(":focus-visible")) { scene.hover(i); if (stageAt() < 1.3 || stageAt() > 2.5) goTo("apps"); } });
  t.addEventListener("blur", () => scene?.hover(-1));
}
$(".filters").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const f = b.dataset.filter;
  $$(".filters button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  const on = tiles.filter((t) => f === "all" || t.dataset.cats.split(" ").includes(f));
  tiles.forEach((t) => t.classList.toggle("off", !on.includes(t)));
  scene?.filter(f === "all" ? null : on.map((t) => t.dataset.app));
});

// ------------------------------------------------------------------ getting around
const screenH = () => stage.offsetHeight || innerHeight;
const stageAt = () => (scrollY - story.offsetTop) / screenH();
function goTo(id, smooth = true) {
  if (!still && id in REST) scrollTo({ top: story.offsetTop + REST[id] * screenH(), behavior: smooth ? "smooth" : "instant" });
  else (id === "top" ? document.body : document.getElementById(id))?.scrollIntoView({ behavior: smooth && !still ? "smooth" : "instant" });
}
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a || a.classList.contains("tile")) return;
  e.preventDefault(); const id = a.getAttribute("href").slice(1); goTo(id);
  if (a.classList.contains("skip")) tiles[0].focus({ preventScroll: true });
});

// ------------------------------------------------------------------ why: the words fill in as you read
const why = $(".why p");
if (!still) {
  const wrap = (node) => { for (const n of [...node.childNodes]) { if (n.nodeType === 1) wrap(n); else n.replaceWith(...n.textContent.split(/(\s+)/).filter(Boolean).map((w) => (w.trim() ? Object.assign(document.createElement("span"), { className: "w", textContent: w }) : w))); } };
  wrap(why);
  const words = $$(".w", why); words.forEach((w, i) => w.style.setProperty("--n", ((i / words.length) * 0.88).toFixed(3)));
}

// ------------------------------------------------------------------ the calendar
const calendar = $(".calendar"), reader = $(".reader");
if (matchMedia("(hover: none)").matches) $("span", reader).textContent = "Tap a day to see what it brought.";
const hello = reader.innerHTML;
const names = (list) => list.split(" ").filter(Boolean);
calendar.addEventListener("pointerover", (e) => { const b = e.target.closest("button"); if (b) read(b); });
calendar.addEventListener("focusin", (e) => read(e.target.closest("button")));
calendar.addEventListener("pointerleave", () => { reader.innerHTML = hello; });
function read(b) { if (!b) return; reader.replaceChildren(Object.assign(document.createElement("b"), { textContent: `${b.dataset.day}: ${$(".what b", b).textContent}` }), Object.assign(document.createElement("span"), { textContent: $(".what span", b).textContent })); }
calendar.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  read(b);
  const list = names(b.dataset.apps); if (!list.length) return;
  open(list[0], $("img", b).getBoundingClientRect()); // one app a day
});
$(".before button").addEventListener("click", (e) => { const b = e.currentTarget; open(b.dataset.app, $("img", b).getBoundingClientRect()); });

let lastY = scrollY;
function onScroll() {
  const y = scrollY, h = innerHeight;
  // the menu steps aside while you read on, and comes back when you scroll up
  if (Math.abs(y - lastY) > 6) { nav.classList.toggle("away", y > lastY && y > h * 0.3); lastY = y; }
  nav.classList.toggle("on-paper", y > story.offsetTop + story.offsetHeight - 50);
  // Phones tint their toolbars with the page's own background: keep it the colour that's on screen.
  const at = stage.parentElement.getBoundingClientRect().bottom < h * 0.9 ? "paper" : scene && stageAt() > 3 ? "under" : "green";
  if (root.dataset.at !== at) { root.dataset.at = at; $("meta[name=theme-color]").content = { green: "#0e3d2e", under: "#04120d", paper: "#eaf1ec" }[at]; }
  if (still) return;
  const w = why.getBoundingClientRect(); why.style.setProperty("--p", clamp((h * 0.86 - w.top) / (h * 0.5 + w.height)).toFixed(4));
  const c = calendar.parentElement.getBoundingClientRect(); calendar.style.setProperty("--p", clamp((h * 0.98 - c.top) / Math.min(h * 0.62, c.height + h * 0.12)).toFixed(4));
  scene?.setScroll(stageAt());
}
addEventListener("scroll", onScroll, { passive: true });
onScroll();

const endBoxy = $(".end .boxy");
if (!still) addEventListener("pointermove", (e) => {
  const r = endBoxy.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) return;
  endBoxy.style.setProperty("--ex", clamp((e.clientX - r.left - r.width / 2) / 400, -1, 1)); endBoxy.style.setProperty("--ey", clamp((e.clientY - r.top - r.height / 2) / 300, -1, 1));
}, { passive: true });

// ------------------------------------------------------------------ the 3D story
async function live() {
  const { createScene } = await import("./scene.js");
  await document.fonts.load('650 84px "Mona Sans"').catch(() => {});
  const canvas = $("#scene"), hero = $(".hero"), foot = $(".hero-foot"), under = $(".under"), apps = $(".apps"), steps = $$(".step"), pins = $$(".pin");
  const made = await createScene({
    canvas,
    apps: tiles.map((t) => ({ id: t.dataset.app, name: $("b", t).textContent, edge: t.dataset.edge })),
    onPick: (i, r) => open(ids[i], r),
    onHover: (i) => { stage.style.cursor = i >= 0 ? "pointer" : ""; },
  });

  const measure = () => {
    const s = stage.getBoundingClientRect(), h1 = $("h1", hero), h = stage.clientHeight, tall = phone.matches, shift = apps.style.transform;
    // the hero moves while you scroll: measure it where it rests
    const at = (el) => { const keep = el.style.transform; el.style.transform = "none"; const r = (el === hero ? h1 : el.firstElementChild).getBoundingClientRect(); el.style.transform = keep; return r; };
    const head = at(hero).bottom - s.top, copy = at(foot).top - s.top;
    made.resize(stage.clientWidth, h, { top: tall ? head + 14 : head + 4, bottom: tall ? copy - 16 : h * 0.94, share: tall ? 0.95 : 0.5 }, tall);
    apps.style.transform = "none";
    made.setSlots(tiles.map((t) => { const r = $(".face", t).getBoundingClientRect(); return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2, size: r.width }; }));
    apps.style.transform = shift;
  };

  const set = (el, o, t) => { el.style.opacity = o.toFixed(3); el.style.transform = t; el.style.visibility = o < 0.005 ? "hidden" : ""; };
  made.onFrame = (u, s) => {
    const leave = ramp(0.04, 0.62, u);
    set(hero, 1 - leave, `translateY(${(-u * 34).toFixed(2)}vh) scale(${(1 + u * 0.12).toFixed(4)})`);
    set(foot, 1 - ramp(0.02, 0.3, u), `translateY(${(-u * 60).toFixed(2)}px)`);
    const come = ramp(0.78, 1.2, u), go = ramp(2.5, 2.8, u);
    apps.style.opacity = (come * (1 - go)).toFixed(3);
    apps.classList.toggle("here", u > 0.98 && u < 2.6);
    under.style.transform = `translateY(${((1 - ramp(2.55, 3.4, u)) * 112).toFixed(2)}%)`;
    steps.forEach((el, k) => {
      const a = k === 0 ? ramp(3.3, 3.62, u) : ramp(3.32 + k * 0.92, 3.58 + k * 0.92, u), b = k === 3 ? 0 : ramp(4.0 + k * 0.92, 4.24 + k * 0.92, u);
      set(el, a * (1 - b), `translateY(calc(${phone.matches ? "0%" : "-50%"} + ${((1 - a) * 70 - b * 70).toFixed(1)}px))`);
    });
    const on = [0, s.stepAI * (1 - s.stepDisk) > 0.7, s.stepDisk * (1 - s.stepNet) > 0.7, s.stepNet > 0.8];
    for (const p of pins) {
      const show = on[p.dataset.step];
      p.classList.toggle("show", !!show);
      if (show) { const at = made.project(p.dataset.at); p.style.transform = `translate(${Math.round(at.x)}px, ${(at.y - (p.classList.contains("no") ? 40 : p.classList.contains("tall") ? 80 : 48)).toFixed()}px) translateX(-50%)`; }
    }
  };

  scene = made;
  measure(); made.setScroll(stageAt(), true);
  new ResizeObserver(() => { measure(); onScroll(); }).observe(stage);
  addEventListener("pointermove", (e) => {
    const s = stage.getBoundingClientRect(), inside = e.pointerType !== "touch" && e.clientY < s.bottom && !sheet.open;
    made.pointer(e.clientX - s.left, e.clientY - s.top, inside);
    if (stageAt() < 0.35) { if (inside && !e.target.closest("a, button")) made.hoverAt(e.clientX - s.left, e.clientY - s.top); else made.hover(-1); }
  }, { passive: true });
  stage.addEventListener("click", (e) => { if (e.target.closest("a, button") || stageAt() > 0.35) return; const s = stage.getBoundingClientRect(); made.clickAt(e.clientX - s.left, e.clientY - s.top); });

  let near = true;
  run = () => (near && !document.hidden && !cinema.open ? made.start() : made.stop());
  new IntersectionObserver(([e]) => { near = e.isIntersecting; run(); }).observe(stage);
  document.addEventListener("visibilitychange", run);
  run();
  requestAnimationFrame(() => root.classList.add("ready"));
}

addEventListener("hashchange", () => { const id = location.hash.slice(1); if (pages.has(id)) { if (id !== shown) open(id); } else if (!id) close(); });
const wanted = location.hash.slice(1);
if (!still) await live().catch((err) => { console.warn("3D is off:", err); scene = null; root.classList.remove("live", "ready"); });
if (pages.has(wanted)) { goTo("apps", false); setTimeout(() => open(wanted), still ? 0 : 350); }
else if (wanted) goTo(wanted, false);
