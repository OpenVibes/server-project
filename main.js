// Server Project: small motion kit. No dependencies, every effect respects prefers-reduced-motion.
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = matchMedia("(pointer: fine)").matches;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// Stagger index for the hero headline's blur-in.
$$(".split .w, .split .swap").forEach((el, i) => el.style.setProperty("--i", i));

// Nav border once the page scrolls.
const nav = $(".nav");
const onScroll = () => nav.classList.toggle("scrolled", scrollY > 12);
addEventListener("scroll", onScroll, { passive: true });
onScroll();

// ---------- Scramble word in the headline ----------
const words = ["streaming service", "notes app", "print server", "voice typing", "taste library", "agent monitor", "app store", "art gallery", "agent inbox", "shopping board", "remote control"];
const swap = $("#swap");
const glyphs = "abcdefghijklmnopqrstuvwxyz#%&*+=<>/";
function scrambleTo(next) {
  const from = swap.textContent;
  const len = Math.max(from.length, next.length);
  const start = performance.now();
  const dur = 520;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    let out = "";
    for (let i = 0; i < len; i++) {
      const settle = i / len;
      if (t >= settle + 0.25 || next[i] === " ") out += next[i] ?? "";
      else if (t >= settle) out += glyphs[(Math.random() * glyphs.length) | 0];
      else out += from[i] ?? "";
    }
    swap.textContent = out;
    if (t < 1) requestAnimationFrame(tick);
    else swap.textContent = next;
  };
  requestAnimationFrame(tick);
}
if (!reduced) {
  let w = 0;
  setInterval(() => {
    if (document.hidden) return;
    w = (w + 1) % words.length;
    scrambleTo(words[w]);
  }, 2600);
}

// ---------- Terminal: lines come up one by one ----------
const term = $(".term");
const lines = $$(".term-body li");
setTimeout(() => {
  lines.forEach((li, i) => setTimeout(() => li.classList.add("on"), reduced ? 0 : 120 * i));
  setTimeout(() => term.classList.add("ready"), reduced ? 0 : 120 * lines.length);
}, reduced ? 0 : 700);

// ---------- Scroll reveals ----------
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.classList.add("in");
    io.unobserve(e.target);
  }
}, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
// Stagger siblings that reveal together.
for (const group of [".why-grid", ".grid", ".also", ".timeline"]) {
  $$(`${group} > .reveal`).forEach((el, i) => el.style.setProperty("--d", i % 4));
}
$$(".reveal").forEach((el) => (reduced ? el.classList.add("in") : io.observe(el)));

// ---------- Stats count up ----------
const statIO = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    statIO.unobserve(e.target);
    const el = e.target;
    const end = +el.dataset.count;
    if (reduced || end === 0) continue;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 600);
      el.textContent = Math.round(end * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(step);
    };
    el.textContent = "0";
    requestAnimationFrame(step);
  }
}, { threshold: 0.6 });
$$("[data-count]").forEach((el) => statIO.observe(el));

// ---------- Filter bar ----------
const chips = $$(".chip");
const cards = $$(".card");
chips.forEach((chip) =>
  chip.addEventListener("click", () => {
    const f = chip.dataset.filter;
    chips.forEach((c) => {
      c.classList.toggle("on", c === chip);
      c.setAttribute("aria-pressed", String(c === chip));
    });
    cards.forEach((card) => {
      const show = f === "all" || card.dataset.cats.split(" ").includes(f);
      if (show) {
        card.classList.remove("hide");
        card.classList.add("in");
        requestAnimationFrame(() => card.classList.remove("fade"));
      } else {
        card.classList.add("fade");
        setTimeout(() => card.classList.contains("fade") && card.classList.add("hide"), reduced ? 0 : 220);
      }
    });
  }),
);

// ---------- Card tilt + spotlight ----------
if (fine && !reduced) {
  for (const card of cards) {
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", `${x * 100}%`);
      card.style.setProperty("--my", `${y * 100}%`);
      card.style.setProperty("--ry", `${(x - 0.5) * 5}deg`);
      card.style.setProperty("--rx", `${(0.5 - y) * 5}deg`);
    });
    card.addEventListener("pointerleave", () => {
      card.style.setProperty("--rx", "0deg");
      card.style.setProperty("--ry", "0deg");
    });
  }

  // Magnetic buttons.
  for (const btn of $$(".magnetic")) {
    btn.addEventListener("pointermove", (e) => {
      const r = btn.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      btn.style.transform = `translate(${dx * 0.18}px, ${dy * 0.25}px)`;
    });
    btn.addEventListener("pointerleave", () => (btn.style.transform = ""));
  }
}

// ---------- Hero background: devices sending packets to the server ----------
// Started after first paint, paused when the hero is off screen or the tab is hidden.
function network(canvas) {
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, dpr = 1, nodes = [], hub = { x: 0, y: 0 }, packets = [];
  let mouse = { x: -1e4, y: -1e4 };
  let running = false, raf = 0, last = 0;

  function layout() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const wide = w > 1020;
    hub = { x: wide ? w * 0.74 : w * 0.5, y: wide ? h * 0.42 : h * 0.62 };
    const count = Math.round(Math.min(34, Math.max(16, (w * h) / 42000)));
    nodes = Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const rad = (0.32 + Math.random() * 0.55) * Math.max(w, h) * 0.55;
      return { x: hub.x + Math.cos(a) * rad, y: hub.y + Math.sin(a) * rad * 0.62, r: 1.2 + Math.random() * 1.6, ph: Math.random() * 6.28 };
    });
    packets = [];
  }

  function spawn() {
    const n = nodes[(Math.random() * nodes.length) | 0];
    const out = Math.random() < 0.35;
    packets.push({ n, t: 0, speed: 0.25 + Math.random() * 0.35, out, amber: Math.random() < 0.22 });
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    ctx.clearRect(0, 0, w, h);

    // Links.
    for (const n of nodes) {
      const near = Math.hypot(n.x - mouse.x, n.y - mouse.y) < 160;
      ctx.strokeStyle = near ? "rgba(61,255,162,0.22)" : "rgba(255,255,255,0.045)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
    }
    // Nodes.
    for (const n of nodes) {
      const near = Math.hypot(n.x - mouse.x, n.y - mouse.y) < 160;
      const a = 0.35 + 0.25 * Math.sin(now / 900 + n.ph);
      ctx.fillStyle = near ? "rgba(61,255,162,0.9)" : `rgba(220,220,235,${a})`;
      ctx.beginPath(); ctx.arc(n.x, n.y, near ? n.r + 1.2 : n.r, 0, 6.283); ctx.fill();
    }
    // Packets.
    if (Math.random() < 0.18) spawn();
    packets = packets.filter((p) => (p.t += dt * p.speed) < 1);
    for (const p of packets) {
      const t = p.out ? 1 - p.t : p.t;
      const x = p.n.x + (hub.x - p.n.x) * t;
      const y = p.n.y + (hub.y - p.n.y) * t;
      const c = p.amber ? "255,159,67" : "61,255,162";
      ctx.fillStyle = `rgba(${c},0.9)`;
      ctx.shadowColor = `rgba(${c},0.9)`; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 6.283); ctx.fill();
      ctx.shadowBlur = 0;
    }
    // Hub.
    const pulse = 1 + 0.08 * Math.sin(now / 500);
    const g = ctx.createRadialGradient(hub.x, hub.y, 0, hub.x, hub.y, 90 * pulse);
    g.addColorStop(0, "rgba(61,255,162,0.22)"); g.addColorStop(1, "rgba(61,255,162,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hub.x, hub.y, 90 * pulse, 0, 6.283); ctx.fill();

    if (running) raf = requestAnimationFrame(frame);
  }

  function start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  layout();
  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(layout, 150); });
  canvas.parentElement.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  canvas.parentElement.addEventListener("pointerleave", () => (mouse = { x: -1e4, y: -1e4 }));
  new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? start() : stop())).observe(canvas);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  canvas.classList.add("on");
}

const canvas = $(".hero-bg");
if (canvas && !reduced) {
  const go = () => network(canvas);
  "requestIdleCallback" in window ? requestIdleCallback(go, { timeout: 800 }) : setTimeout(go, 300);
}
