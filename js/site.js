/* Simo portfolio. No libraries.
   1 helpers   2 motion lines   3 films   4 player   5 opening   6 Flick pad   7 contact   8 top bar */
(() => {
"use strict";

/* ---------- 1. Helpers ---------- */
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const part = (v, a, b) => clamp((v - a) / (b - a));
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const { LOGO, MOTION } = window;
if (still) document.documentElement.classList.add("still");

const bezier = (x1, y1, x2, y2) => {
  const f = (a, b, t) => ((1 - 3 * b + 3 * a) * t + 3 * b - 6 * a) * t * t + 3 * a * t;
  return x => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let a = 0, b = 1, t = x;
    for (let i = 0; i < 22; i++) { f(x1, x2, t) < x ? a = t : b = t; t = (a + b) / 2; }
    return f(y1, y2, t);
  };
};
// Simo's Flow curves
const CURVES = {
  snap: [.088, .864, .151, .873], drift: [.192, .594, .831, .38], launch: [.864, .198, .849, .273],
  morph: [.396, .008, .016, .986], hold: [.97, .017, .994, .037], glide: [0, .634, .358, .984],
};
const snap = bezier(...CURVES.snap), morph = bezier(...CURVES.morph);
const smooth = t => t * t * (3 - 2 * t);
const land = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 1.55 * (t - 1) ** 3 + .55 * (t - 1) ** 2; // about 3% over
const chase = (now, goal, dt, speed) => Math.abs(goal - now) < .0004 ? goal : lerp(now, goal, 1 - Math.exp(-speed * Math.min(dt, 120)));
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent && parent.append(e); return e;
};
const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

// Everything that moves shares one loop
const movers = new Set();
(function loop(now) { for (const m of movers) m(now); requestAnimationFrame(loop); })(performance.now());

// A plucked string: n points, both ends tied down
class Wire {
  constructor(n) { this.n = n; this.u = new Float32Array(n); this.v = new Float32Array(n); this.awake = false; this.last = 0; }
  hit(at, push, width) {
    for (let i = 1; i < this.n - 1; i++) {
      const g = Math.exp(-.5 * ((i - at) / width) ** 2), ends = Math.min(1, i / 9, (this.n - 1 - i) / 9);
      this.v[i] += push * g * ends;
    }
    this.awake = true;
  }
  step(now) {
    if (!this.awake) { this.last = now; return; }
    const { u, v, n } = this, count = clamp(Math.round((now - this.last) / 2.6), 1, 14); this.last = now;
    let sum = 0;
    for (let s = 0; s < count; s++) {
      for (let i = 1; i < n - 1; i++) v[i] = (v[i] + .3 * (u[i - 1] + u[i + 1] - 2 * u[i]) - .0005 * u[i]) * .986;
      for (let i = 1; i < n - 1; i++) u[i] += v[i];
    }
    for (let i = 0; i < n; i++) sum += Math.abs(u[i]) + Math.abs(v[i]);
    if (sum < n * .02) { u.fill(0); v.fill(0); this.awake = false; }
  }
}

/* ---------- 2. Motion lines: each film's measured motion, used as its scrubber ---------- */
const motionAt = (id, f) => {
  const m = MOTION[id].m, x = clamp(f) * (m.length - 1), i = Math.min(m.length - 2, Math.floor(x));
  return lerp(m[i], m[i + 1], x - i) / 100;
};
const linePath = id => "M" + MOTION[id].m.map((v, i, a) => `${(i / (a.length - 1) * 1000).toFixed(1)} ${100 - v}`).join("L");

class Line {
  constructor(el, id, seek) {
    this.el = el; this.seek = seek; this.f = 0; this.amp = 1; this.since = 0;
    const layer = cls => { const s = svg("svg", { viewBox: "0 0 1000 100", preserveAspectRatio: "none", "aria-hidden": "true" }, el); return [s, svg("path", { class: cls }, s)]; };
    [, this.rest] = layer("rest"); [this.doneBox, this.done] = layer("done");
    this.dot = document.createElement("span"); this.dot.className = "dot"; el.append(this.dot);
    Object.entries({ role: "slider", tabindex: 0, "aria-valuemin": 0 }).forEach(([k, v]) => el.setAttribute(k, v));
    this.use(id);
    new ResizeObserver(() => { this.w = el.clientWidth; this.h = el.clientHeight; this.draw(true); }).observe(el);
    const to = e => { const r = el.getBoundingClientRect(); this.seek(clamp((e.clientX - r.left) / r.width)); };
    el.addEventListener("pointerdown", e => { if (e.button) return; el.setPointerCapture(e.pointerId); this.drag = true; to(e); });
    el.addEventListener("pointermove", e => this.drag && to(e));
    for (const t of ["pointerup", "pointercancel"]) el.addEventListener(t, () => { if (this.drag) { this.drag = false; this.seek(this.f, true); } });
    el.addEventListener("keydown", e => {
      const s = 1 / MOTION[this.id].d, step = { ArrowRight: s, ArrowUp: s, ArrowLeft: -s, ArrowDown: -s, PageUp: 5 * s, PageDown: -5 * s }[e.key];
      const f = e.key === "Home" ? 0 : e.key === "End" ? .999 : step ? clamp(this.f + step, 0, .999) : null;
      if (f !== null) { e.preventDefault(); e.stopPropagation(); this.seek(f, true); }
    });
  }
  use(id) {
    this.id = id; const d = linePath(id); this.rest.setAttribute("d", d); this.done.setAttribute("d", d);
    this.el.setAttribute("aria-valuemax", Math.round(MOTION[id].d)); this.draw(true);
  }
  name(t) { this.el.setAttribute("aria-label", `Position in ${t}`); }
  flatten() { this.el.classList.add("flat"); this.amp = 0; this.draw(true); }
  rise(now) { if (this.amp || this.since) return; this.el.classList.remove("flat"); this.since = now; }
  set(f) { this.f = clamp(f); this.draw(); }
  draw(force) {
    if (!this.w) return;
    if (this.since) { this.amp = morph((performance.now() - this.since) / 1300); if (this.amp >= 1) this.since = 0; force = true; }
    if (!force && Math.abs(this.f - this.shown) < 2e-4) return;
    this.shown = this.f;
    const x = this.f * this.w, y = 8 + (this.h - 16) * (1 - motionAt(this.id, this.f) * this.amp);
    this.dot.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`;
    this.doneBox.style.clipPath = `inset(-20px ${(100 - this.f * 100).toFixed(3)}% -20px -20px)`;
    const s = Math.round(this.f * MOTION[this.id].d);
    if (s !== this.said) { this.said = s; this.el.setAttribute("aria-valuenow", s); this.el.setAttribute("aria-valuetext", clock(s)); }
  }
}

/* ---------- 3. Films on the page ---------- */
// Seeks one video without piling up requests
const seeker = v => {
  let want = null;
  v.addEventListener("seeked", () => { if (want !== null) { const t = want; want = null; v.currentTime = t; } });
  return t => { if (v.seeking) want = t; else v.currentTime = t; };
};
// Nothing here ever starts a video. A film is a still picture with a play button until the visitor clicks it;
// the light copy is only fetched when someone drags the line, to show that moment as a still.
class Still {
  constructor(id, title, frames, also) {
    Object.assign(this, { id, title, frames, also, at: 0, videos: [] });
    this.pics = frames.map(f => $("img", f)); this.posters = this.pics.map(p => p.getAttribute("src"));
    frames.forEach(f => { const b = document.createElement("span"); b.className = "go"; b.setAttribute("aria-hidden", "true"); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8.6 5.6v12.8L19 12z"/></svg>'; f.append(b); });
  }
  idOf(i) { return i ? this.also : this.id; }
  get length() { return MOTION[this.id].d; }
  load() {
    if (this.videos.length) return;
    this.videos = this.frames.map((f, i) => {
      const v = document.createElement("video");
      Object.assign(v, { muted: true, playsInline: true, preload: "auto", src: `films/${this.idOf(i)}-loop.mp4` });
      v.setAttribute("aria-hidden", "true"); v.tabIndex = -1; v.go = seeker(v); v.style.visibility = "hidden";
      v.addEventListener("seeked", () => { if (this.at) v.style.visibility = ""; }); // the picture stays until the moment is ready
      this.pics[i].after(v); return v;
    });
  }
  show(f) { this.at = clamp(f) * this.length; this.moved && this.moved(); }
  seekTo(f) { this.load(); this.show(Math.min(f, .998)); this.videos.forEach(v => v.go(Math.min(this.at, this.length - .05))); }
  // Back from the player: keep the picture it stopped on, or the cover if it played to the end
  back(i, t, picture) {
    if (t < .1 || t > this.length - .6) { this.show(0); this.videos.forEach(v => { v.style.visibility = "hidden"; }); this.pics.forEach((p, k) => { p.src = this.posters[k]; }); return; }
    if (picture) { this.pics[i].src = picture; if (this.videos[i]) this.videos[i].style.visibility = "hidden"; }
    if (this.videos.length) this.seekTo(t / this.length); else this.show(t / this.length);
  }
}
class Film extends Still {
  constructor(el) {
    super(el.dataset.film, el.dataset.title, $$(".frame", el), el.dataset.also);
    this.line = new Line($(".line", el), this.id, f => this.seekTo(f)); this.line.name(this.title);
    if (!still) this.line.flatten();
    const watch = $(".watch", el);
    watch.addEventListener("click", e => { e.preventDefault(); theatre.open(this, 0, watch); });
    this.frames.forEach((f, i) => f.addEventListener("click", () => theatre.open(this, i, watch)));
    new IntersectionObserver(([e], o) => { if (e.isIntersecting) { this.line.rise(performance.now()); o.disconnect(); } }, { rootMargin: "0px 0px -8% 0px" }).observe(this.line.el);
    movers.add(() => { if (this.line.since) this.line.draw(); });
  }
  moved() { this.line.set(this.at / this.length); }
}

/* ---------- 4. Player: the film grows out of its place on the page, and goes back to it ---------- */
const theatre = (() => {
  const el = $(".theatre"), v = $("video", el), dark = $(".dark", el), deck = $(".deck", el);
  let film, index, opener, busy = false;
  const line = new Line($(".line", el), "reel", (f, end) => { v.go(f * v.duration || 0); line.set(f); if (end && !v.ended && !el.classList.contains("paused")) v.play(); });
  v.go = seeker(v);
  const api = { on: false };
  const place = () => {
    const tall = api.aspect < 1, pad = innerWidth < 860 ? 0 : 28, room = innerHeight - deck.offsetHeight - 24 - pad * 2 - (pad ? 0 : 40);
    const w = Math.min(innerWidth - pad * 2, room * api.aspect), h = w / api.aspect;
    const r = { x: (innerWidth - w) / 2, y: pad + (room - h) / 2 + (pad ? 0 : 20), w, h };
    Object.assign(v.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" }); return r;
  };
  const source = () => { const r = film.frames[index].getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const seen = r => r.y + r.h > 40 && r.y < innerHeight - 40;
  const move = (to, back) => {
    let from = source(); if (!seen(from)) from = { x: to.x + to.w * .1, y: to.y + to.h * .1, w: to.w * .8, h: to.h * .8 };
    const s = from.w / to.w, rad = parseFloat(css("--r")) || 18, o = { duration: still ? 1 : back ? 620 : 780, easing: css("--morph"), fill: "both", direction: back ? "reverse" : "normal" };
    if (back) o.easing = "linear"; // reversed below with its own curve
    const small = { transform: `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${s})`, borderRadius: `${22 / s}px` }, big = { transform: "none", borderRadius: "10px" };
    const hole = `inset(${from.y}px ${innerWidth - from.x - from.w}px ${innerHeight - from.y - from.h}px ${from.x}px round 22px)`, full = "inset(0px 0px 0px 0px round 0px)";
    const opt = { duration: o.duration, easing: css("--morph"), fill: "both" };
    deck.animate(back ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0, transform: "translateY(18px)" }, { opacity: 0, transform: "translateY(18px)", offset: .45 }, { opacity: 1, transform: "none" }], { ...opt, duration: back ? 160 : opt.duration, easing: css("--snap") });
    dark.animate(back ? [{ clipPath: full }, { clipPath: hole }] : [{ clipPath: hole }, { clipPath: full }], opt);
    return v.animate(back ? [big, small] : [small, big], opt).finished;
  };
  const snapshot = from => {
    try {
      const c = document.createElement("canvas"); c.width = from.videoWidth || from.naturalWidth; c.height = from.videoHeight || from.naturalHeight; if (!c.width) return "";
      c.getContext("2d").drawImage(from, 0, 0); return c.toDataURL("image/jpeg", .9);
    } catch { return ""; }
  };
  const flag = (n, on) => { el.classList.toggle(n, on); };
  const labels = () => {
    flag("paused", v.paused); flag("muted", v.muted);
    $("[data-do=play]", el).setAttribute("aria-label", v.paused ? "Play" : "Pause");
    $("[data-do=mute]", el).setAttribute("aria-label", v.muted ? "Turn sound on" : "Mute");
  };
  const act = {
    play() { v.paused ? v.play() : v.pause(); },
    mute() { v.muted = !v.muted; },
    async close() {
      if (busy) return; busy = true; v.pause();
      try { await move(place(), true); } catch {}
      el.close();
    },
  };
  api.open = (f, i, from) => {
    if (api.on) return; film = f; index = i; opener = from; api.on = true; busy = false;
    const id = f.idOf(i), at = f.at || 0, scrub = f.videos[i], small = scrub && scrub.style.visibility !== "hidden" && scrub.videoWidth ? scrub : f.pics && f.pics[i];
    api.aspect = id.endsWith("vertical") ? 9 / 16 : 16 / 9;
    v.poster = small && snapshot(small) || `posters/${id}.jpg`; // the picture that was on the page, while the full film loads
    v.src = `films/${id}.mp4`; v.currentTime = at > MOTION[id].d - 3 ? 0 : at; v.muted = false; v.loop = false;
    line.use(id); line.set(at / MOTION[id].d); line.name(f.title); $(".deck-title", el).textContent = f.title;
    el.showModal(); document.documentElement.style.overflow = "hidden";
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    labels(); move(place()).catch(() => {}); $("[data-do=play]", el).focus({ preventScroll: true });
  };
  el.addEventListener("cancel", e => { e.preventDefault(); act.close(); });
  el.addEventListener("close", () => {
    api.on = false; busy = false; document.documentElement.style.overflow = "";
    const t = v.currentTime, picture = v.readyState > 1 ? snapshot(v) : ""; v.getAnimations().forEach(a => a.cancel()); v.pause(); v.removeAttribute("src"); v.load();
    film.back(index, t, picture); opener && opener.focus({ preventScroll: true });
  });
  $$("[data-do]", el).forEach(b => b.addEventListener("click", () => act[b.dataset.do]()));
  v.addEventListener("click", act.play); dark.addEventListener("click", act.close);
  for (const t of ["play", "pause", "volumechange", "ended"]) v.addEventListener(t, labels);
  el.addEventListener("keydown", e => {
    const k = e.key.toLowerCase();
    if (k === " " && e.target.tagName !== "BUTTON") { e.preventDefault(); act.play(); }
    if (k === "m") act.mute();
    if (k === "escape") { e.preventDefault(); act.close(); }
    if (k === "arrowright" || k === "arrowleft") v.go(clamp(v.currentTime + (k === "arrowright" ? 2 : -2), 0, v.duration - .1));
  });
  addEventListener("resize", () => { if (api.on) { v.getAnimations().forEach(a => a.finish()); place(); } });
  movers.add(() => { if (api.on && v.duration && !line.drag && !v.seeking) line.set(v.currentTime / v.duration); });
  return api;
})();

/* ---------- 5. Opening ---------- */
(() => {
  const open = $(".open"), stage = $(".stage"), scene = $(".scene"), lens = $(".lens"), words = $(".words"), row = $(".reel-row"), lineBox = $(".reel-line");
  const N = 241, colour = document.documentElement.classList.contains("colour"), put = [];
  const letters = svg("g", { class: "flat", fill: "var(--blue)" }, scene);
  const parts = [
    [svg("path", { d: LOGO.s }, letters), 41, 103], [svg("circle", { cx: 119.5, cy: 15.5, r: 15.5 }, letters), 119.5, 15.5],
    [svg("rect", { x: 108, y: 54, width: 23, height: 100 }, letters), 119.5, 104], [svg("rect", { x: 154, y: 54, width: 24, height: 100 }, letters), 166, 104],
  ];
  const idle = svg("path", { fill: "none", stroke: "var(--idle)", "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: 0 }, scene);
  const clip = svg("rect", { x: -50, y: -4000, height: 9000 }, svg("clipPath", { id: "played" }, scene));
  const path = svg("path", { class: "wire", fill: "none", stroke: "var(--blue)", "stroke-linejoin": "round", "stroke-linecap": "round", "clip-path": "url(#played)" }, scene);
  const ring = svg("rect", { class: "flat", fill: "none", stroke: "var(--blue)" }, scene);

  // Centre line of the m, evenly resampled, with its normals
  const W = (() => {
    const w = LOGO.w, d = [0]; for (let i = 1; i < w.length; i++) d.push(d[i - 1] + Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1]));
    let j = 0; return Array.from({ length: N }, (_, i) => { const t = i / (N - 1) * d.at(-1); while (j < w.length - 2 && d[j + 1] < t) j++; const f = (t - d[j]) / (d[j + 1] - d[j]); return [lerp(w[j][0], w[j + 1][0], f), lerp(w[j][1], w[j + 1][1], f)]; });
  })();
  const Nrm = W.map((_, i) => { const a = W[Math.max(0, i - 2)], b = W[Math.min(N - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const G = W.map((_, i) => motionAt("reel", i / (N - 1))), mid = G.reduce((a, b) => a + b) / N;

  // The headline arrives word by word
  const says = $$(".say", words);
  says.forEach(s => { const t = s.textContent.trim().split(/\s+/); s.textContent = ""; t.forEach((w, i) => { const e = document.createElement("span"); e.className = "w"; e.textContent = w + (i < t.length - 1 ? " " : ""); s.append(e, i < t.length - 1 ? document.createElement("wbr") : ""); }); });

  let L, F, lastFrame = 0, p = 0, born = 0, T = 0, seen = true, dirty = true;
  const measure = () => {
    const vw = stage.clientWidth, vh = stage.clientHeight, m = parseFloat(getComputedStyle(words).left);
    const wordsTop = vh - words.offsetHeight - parseFloat(getComputedStyle(words).bottom), top = 76, room = wordsTop - top;
    const k = Math.min((vw - m * 2) / 618, (room - 40) / 193);
    L = { k, x: m, y: top + (room - 193 * k) / 2, vw, vh };
    L.cx = L.x + 559 * k; L.cy = L.y + 106.5 * k; L.sw = (colour ? 13.5 : 23.4) * k; L.r = 58.8 * k - L.sw; // the 3D o is thinner
    const capH = Math.max(50, $(".cap", row).offsetHeight), gh = vw < 860 ? 56 : 64, below = 22 + gh + 14 + capH, gap = vw < 860 ? 20 : 26;
    const w = Math.min(vw - m * 2, (vh - below - gap * 2) * 16 / 9), h = w * 9 / 16;
    F = { w, h, x: (vw - w) / 2, y: Math.max(gap, (vh - h - below) / 2), gh, rad: parseFloat(css("--r")) || Math.min(22, Math.max(12, vw * .015)) };
    F.gy = F.y + h + 22;
    Object.assign(lens.style, { width: w + "px", height: h + "px" });
    Object.assign(row.style, { left: F.x + "px", width: w + "px", top: F.gy + "px" }); lineBox.style.height = gh + "px";
    dirty = true;
  };

  const reel = new Still("reel", "Showreel", [lens]), line = { f: 0 };
  reel.moved = () => { line.f = reel.at / reel.length; dirty = true; };

  // The same scrubbing as the other films, drawn in the scene
  Object.entries({ role: "slider", tabindex: -1, "aria-valuemin": 0, "aria-valuemax": Math.round(MOTION.reel.d), "aria-label": "Position in Showreel" }).forEach(([k, v]) => lineBox.setAttribute(k, v));
  lineBox.style.cursor = "ew-resize";
  const to = e => { const r = lineBox.getBoundingClientRect(); reel.seekTo(clamp((e.clientX - r.left) / r.width, 0, .998)); };
  lineBox.addEventListener("pointerdown", e => { if (e.button) return; lineBox.setPointerCapture(e.pointerId); line.drag = true; to(e); });
  lineBox.addEventListener("pointermove", e => line.drag && to(e));
  for (const t of ["pointerup", "pointercancel"]) lineBox.addEventListener(t, () => { line.drag = false; });
  lineBox.addEventListener("keydown", e => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); reel.seekTo(clamp((reel.at + s) / reel.length)); } });
  $(".watch", row).addEventListener("click", e => { e.preventDefault(); theatre.open(reel, 0, e.currentTarget); });
  lens.addEventListener("click", () => p > .9 ? theatre.open(reel, 0, $(".watch", row)) : scrollTo({ top: open.offsetTop + open.offsetHeight - parseFloat(getComputedStyle(open).paddingBottom) - innerHeight, behavior: "smooth" }));

  const begin = now => {
    born = now; const all = says.map(s => $$(".w", s));
    all[0].forEach((w, i) => setTimeout(() => w.classList.add("on"), 120 + i * 75));
    all[1].forEach((w, i) => setTimeout(() => w.classList.add("on"), 1150 + i * 85));
    setTimeout(() => words.classList.add("in"), 1750);
  };

  const frame = now => {
    if (!born || !seen) return;
    const goal = still ? 0 : clamp(-open.getBoundingClientRect().top / (open.offsetHeight - parseFloat(getComputedStyle(open).paddingBottom) - innerHeight) / .86);
    const dt = lastFrame ? Math.min(now - lastFrame, 60) : 0, before = p; p = chase(p, goal, dt, .0105); lastFrame = now;
    const t = still ? 99 : T += dt / 1000 * (goal > .01 && T < 3 ? 4 : 1); // scrolling early hurries the entrance along
    if (t > 4 && p === before && !dirty) return; dirty = false;

    /* where the o is, and how far it has opened */
    const a = smooth(part(p, 0, .62)), b = morph(part(p, .3, 1)), pop = land(part(t, 1.72, 2.3));
    /* the entrance: a ball grows, rolls along the m and opens into the o */
    const ball = land(part(t, .1, .6)), roll = morph(part(t, .72, 2.05)), swell = lerp(.9, 1, land(part(t, 1.72, 2.2)));
    const h = lerp(L.r * 2, F.h, a), w = Math.max(h, lerp(h, F.w, b)), cx = lerp(L.cx, F.x + F.w / 2, a), cy = lerp(L.cy, F.y + F.h / 2, a);
    const zoom = h / (L.r * 2), sw = lerp(L.sw, 0, smooth(part(p, .05, .8))), hair = part(p, .7, .82), rad = lerp(h / 2, F.rad, b), s = Math.max(.0001, h / F.h * pop * (colour ? 1 + .035 * sw / L.sw : 1));
    const at = roll * (N - 1), i0 = Math.min(N - 2, Math.floor(at)), tip = [lerp(W[i0][0], W[i0 + 1][0], at - i0), lerp(W[i0][1], W[i0 + 1][1], at - i0)];
    const lift = 1 - smooth(part(roll, 0, .14)), reach = smooth(part(roll, .72, 1)), kz = L.k * zoom ** .8;
    const bx = cx + (tip[0] + (559 - W[N - 1][0]) * reach - 559) * kz, by = cy + (tip[1] + (104 - W[0][1]) * lift + (106.5 - W[N - 1][1]) * reach - 106.5) * kz;
    lens.style.transform = `translate(${bx - F.w * s / 2}px,${by - F.h * s / 2}px) scale(${s})`;
    lens.style.clipPath = `inset(0 ${((F.w - w / (h / F.h)) / 2).toFixed(2)}px round ${(rad / (h / F.h)).toFixed(2)}px)`;
    const grow = ball * swell, ow = (w + sw * 2) * grow, oh = (h + sw * 2) * grow, hw = w * pop, hh = h * pop, o = Math.max(0, (oh - hh) / 2) + 1; // solid until the hole opens
    for (const [k, v] of [["x", bx - ow / 2 + o / 2], ["y", by - oh / 2 + o / 2], ["width", Math.max(0, ow - o)], ["height", Math.max(0, oh - o)], ["rx", Math.max(0, rad * pop + o / 2)], ["stroke-width", o]]) ring.setAttribute(k, v.toFixed(2));
    ring.setAttribute("stroke-opacity", lerp(1, .16, hair)); ring.style.display = ball > 0 ? "" : "none"; lens.style.visibility = pop > 0 ? "visible" : "hidden";

    /* letters: the camera pushes in on the o, they leave with it */
    const push = zoom ** .8;
    if (p < .7) {
      letters.style.display = "";
      letters.setAttribute("transform", `translate(${cx} ${cy}) scale(${L.k * push}) translate(-559 -106.5)`);
      parts.forEach(([e, x, y], i) => { // they split off the ball
        const g = i === 3 ? (ball >= .98 ? 1 : 0) : land(part(t, [.74, .86, .66][i], [1.4, 1.5, 1.24][i])), z = Math.max(0, lerp(.25, 1, g)) * (g > 0 ? 1 : 0);
        put[i] = [lerp(166, x, g) - x, lerp(104, y, g) - y, z, x, y];
        e.setAttribute("transform", g === 1 ? "" : `translate(${lerp(166, x, g)} ${lerp(104, y, g)}) scale(${z}) translate(${-x} ${-y})`);
      });
    } else letters.style.display = "none";
    words.style.transform = `translate(${(-(cx - L.cx) * -.15 - p * L.vw * .1).toFixed(1)}px,${(smooth(part(p, 0, .45)) * L.vh * .62).toFixed(1)}px)`;
    words.style.visibility = p > .5 ? "hidden" : "";

    /* the line: the ball leaves the m behind it, then it unrolls into the reel's motion line */
    const e = morph(part(p, .1, .92)), detail = smooth(part(p, .55, .9)); // the peaks rise once the line is thin
    let d = "", pts = [];
    for (let i = 0; i < N; i++) {
      const q = i / (N - 1), late = i > at; let [x, y] = late ? tip : W[i];
      x = cx + (x - 559) * kz; y = cy + (y - 106.5) * kz;
      if (e > 0) { x = lerp(x, F.x + q * F.w, e); y = lerp(y, F.gy + 8 + (F.gh - 16) * (1 - lerp(mid, G[i], detail)), e); }
      d += (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1); if (colour) pts.push([x, y]); if (late) break;
    }
    path.setAttribute("d", d);
    path.style.display = roll > 0 ? "" : "none";
    path.setAttribute("stroke-width", lerp(22.6 * L.k, 3, smooth(part(p, .08, .7))).toFixed(2));

    /* played and unplayed halves, and the small o that rides the line */
    const ride = smooth(part(p, .82, .98)), px = F.x + line.f * F.w;
    if (ride > 0) idle.setAttribute("d", d); idle.setAttribute("opacity", ride ? 1 : 0);
    clip.setAttribute("width", (lerp(L.vw + 100, px + 50, ride)).toFixed(1));
    dot.setAttribute("transform", `translate(${px.toFixed(2)} ${(F.gy + 8 + (F.gh - 16) * (1 - motionAt("reel", line.f))).toFixed(2)}) scale(${land(ride).toFixed(3)})`);
    if (colour) { // everything the 3D version needs to draw the same moment
      const thick = lerp(22.6 * L.k, 3, smooth(part(p, .08, .7)));
      window.SIMO = { t, p, L, F, cx, cy, kz, zoom, put, at, W, N, tip, bx, by, w, h, rad, sw, pop, grow, thick, roll, ball, pts };
      path.style.opacity = thick < 6 || !document.documentElement.classList.contains("gl") ? 1 : 0; // no 3D on this device: the flat line stays
    }
    row.classList.toggle("on", p > .9); lens.classList.toggle("ready", p > .9); lineBox.tabIndex = p > .9 ? 0 : -1;
    lineBox.setAttribute("aria-valuenow", Math.round(line.f * MOTION.reel.d));
  };
  if (!still) for (const e of [letters, ring, path]) e.style.display = "none"; // nothing shows before the first frame
  const dot = svg("circle", { r: 7.5, fill: "#fff", stroke: "var(--blue)", "stroke-width": 5, transform: "scale(0)" }, scene);

  measure(); addEventListener("resize", measure);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; dirty = true; }).observe(open);
  if (still) { // no scroll-driven scene: logo first, then the reel as a normal film
    words.classList.add("in"); $$(".w", words).forEach(w => w.classList.add("on")); lens.style.display = "none"; row.remove();
    const f = document.createElement("section"); f.style.padding = "40px var(--m) 0";
    f.innerHTML = `<figure class="film" data-film="reel" data-title="Showreel"><div class="frame"><img src="posters/reel.jpg" alt="Showreel"></div><div class="line"></div><figcaption class="cap"><p><b>Showreel</b></p><a class="pill watch" href="films/reel.mp4">Watch with sound</a></figcaption></figure>`;
    open.after(f);
  }
  Promise.race([document.fonts.load('520 40px "Mona Sans"'), new Promise(r => setTimeout(r, 1200))]).then(() => { measure(); requestAnimationFrame(n => { begin(n); movers.add(frame); }); });
})();

$$("figure.film").forEach(el => new Film(el));
$$(".time").forEach(t => { t.textContent = clock(MOTION[t.closest(".film").dataset.film].d); });
$$("[data-play]").forEach(b => b.addEventListener("click", () => {
  const id = b.dataset.play; theatre.open({ id, title: b.dataset.title, frames: [$(".pad")], videos: [], at: 0, idOf: () => id, back() {} }, 0, b);
}));

/* ---------- 6. Flick pad: hold, flick to a curve, let go ---------- */
(() => {
  if (!$(".pad")) return; // the tools are off the page, kept in not-shown/with-tools
  const pad = $(".pad"), cv = $("canvas", pad), c = cv.getContext("2d"), say = $("[aria-live]", pad);
  const set = [["Snap", "snap"], ["Glide", "glide"], ["Morph", "morph"], ["Hold", "hold"], ["Launch", "launch"], ["Drift", "drift"]].map(([name, k]) => ({ name, b: CURVES[k], f: bezier(...CURVES[k]) }));
  const linear = { name: "No ease", f: x => x };
  let W = 0, H = 0, now = linear, start = 0, wheel = null, seen = false, hover = -1;
  new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio || 1); W = pad.clientWidth; H = pad.clientHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); }).observe(pad);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(pad);
  const size = () => Math.min(150, W * .3, H * .34);

  const draw = t => {
    if (!seen || !W) return;
    c.clearRect(0, 0, W, H);
    const r = clamp(W * .042, 13, 38), x0 = W * .13, x1 = W * .87, y = H * .47, MOVE = 1300, REST = 520;
    const cycle = (t - start) % ((MOVE + REST) * 2), back = cycle > MOVE + REST, q = still ? .5 : clamp((back ? cycle - MOVE - REST : cycle) / MOVE);
    // one faint ring for every other frame: where they bunch up the ball is slow
    const steps = 26; c.lineWidth = 1.5;
    for (let i = 0; i <= steps; i++) {
      const g = now.f(i / steps), x = lerp(back ? x1 : x0, back ? x0 : x1, g), lit = i / steps <= q;
      c.strokeStyle = lit ? "#6b82c4" : "#39393e"; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
    }
    c.fillStyle = "#fff"; c.beginPath(); c.arc(lerp(back ? x1 : x0, back ? x0 : x1, now.f(q)), y, r, 0, 7); c.fill();
    c.font = `520 ${clamp(W * .026, 16, 23)}px "Mona Sans"`; c.textAlign = "left"; c.textBaseline = "top"; c.fillStyle = "#fff"; c.fillText(now.name, W * .05, H * .07);
    if (wheel) drawWheel(t);
  };
  const drawWheel = t => {
    const R = size(), r = R * .39, open = snap((t - wheel.t) / 420), shut = wheel.end ? 1 - snap((t - wheel.end) / 260) : 1;
    if (shut <= .01) { wheel = null; return; }
    c.save(); c.translate(wheel.x, wheel.y); const s = lerp(.55, 1, still ? 1 : open) * lerp(.86, 1, shut); c.scale(s, s); c.globalAlpha = Math.min(1, open * 1.6) * shut;
    const seg = Math.PI / 3, gap = .0305;
    set.forEach((e, i) => {
      const mid = -Math.PI / 2 + i * seg, a = mid - seg / 2, b = mid + seg / 2, on = hover === i, out = on ? R + 5 : R;
      c.beginPath(); c.arc(0, 0, out, a + gap, b - gap); c.arc(0, 0, r, b - gap * 2.1, a + gap * 2.1, true); c.closePath();
      c.fillStyle = on ? "#34496b" : "#2c2c30"; c.fill(); if (on) { c.strokeStyle = "#4f8fe3"; c.lineWidth = 2; c.stroke(); }
      const m = (R + r) / 2 + 1, gx = Math.cos(mid) * m, gy = Math.sin(mid) * m, g = R * .17;
      c.strokeStyle = on ? "#fff" : "#c9c9cf"; c.lineWidth = 2; c.lineCap = "round"; c.beginPath();
      c.moveTo(gx - g / 1.6, gy + g * .32); c.bezierCurveTo(gx - g / 1.6 + e.b[0] * g * 1.25, gy + g * .32 - e.b[1] * g, gx - g / 1.6 + e.b[2] * g * 1.25, gy + g * .32 - e.b[3] * g, gx + g / 1.6, gy - g * .68); c.stroke();
      c.fillStyle = on ? "#fff" : "#c9c9cf"; c.font = `540 ${Math.max(11, R * .093)}px "Mona Sans"`; c.textAlign = "center"; c.textBaseline = "top"; c.fillText(e.name, gx, gy + g * .62);
    });
    c.restore();
  };
  movers.add(draw);

  const openAt = (x, y) => { const R = size() + 10; wheel = { x: clamp(x, R, W - R), y: clamp(y, R, H - R), t: performance.now(), px: x, py: y }; hover = -1; pad.classList.add("used"); };
  const aim = (x, y) => { const dx = x - wheel.px, dy = y - wheel.py; hover = Math.hypot(dx, dy) < size() * .22 ? -1 : Math.round((Math.atan2(dy, dx) + Math.PI / 2 + Math.PI * 2) / (Math.PI / 3)) % 6; };
  const drop = () => { if (!wheel || wheel.end) return; if (hover >= 0) { now = set[hover]; start = performance.now(); say.textContent = `${now.name} applied`; } wheel.end = performance.now(); };
  const at = e => { const r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let wait = 0, held = false, first;
  pad.addEventListener("pointerdown", e => {
    if (e.button) return; first = at(e); held = true;
    const go = () => { if (held) { openAt(...first); try { pad.setPointerCapture(e.pointerId); } catch {} } };
    e.pointerType === "mouse" ? go() : wait = setTimeout(go, 170);
  });
  pad.addEventListener("pointermove", e => { if (wheel && !wheel.end) aim(...at(e)); });
  const up = () => { clearTimeout(wait); held = false; drop(); };
  pad.addEventListener("pointerup", up); pad.addEventListener("pointercancel", () => { clearTimeout(wait); held = false; hover = -1; drop(); });
  pad.addEventListener("touchmove", e => { if (wheel && !wheel.end) e.preventDefault(); }, { passive: false });
  pad.addEventListener("contextmenu", e => e.preventDefault());
  pad.addEventListener("keydown", e => {
    const on = wheel && !wheel.end;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (on) drop(); else { openAt(W / 2, H / 2); hover = 0; say.textContent = set[0].name; } }
    else if (on && /^Arrow/.test(e.key)) { e.preventDefault(); hover = (hover + (/Right|Down/.test(e.key) ? 1 : 5)) % 6; say.textContent = set[hover].name; }
    else if (on && e.key === "Escape") { hover = -1; drop(); }
  });
  pad.addEventListener("blur", () => { hover = -1; drop(); });
})();

/* ---------- 7. Contact: the o opens into blue, the line runs into the button ---------- */
(() => {
  const end = $(".end"), stage = $(".end-stage"), blue = $(".blue"), disc = $(".disc"), path = $(".string path"), N = 181, wire = new Wire(N);
  let B, lastFrame = 0, q = -1, seen = false, sent = 0;
  const measure = () => { const s = stage.getBoundingClientRect(); B = { w: s.width, h: s.height, r: disc.offsetWidth / 2, x: disc.offsetLeft + disc.offsetWidth / 2, y: disc.offsetTop + disc.offsetHeight / 2 }; q = -1; };
  measure(); addEventListener("resize", measure); document.fonts.ready.then(measure);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(end);
  path.setAttribute("stroke-width", innerWidth < 860 ? 6 : 10);
  let drawn = false;
  movers.add(now => {
    if (!seen) return;
    const goal = still ? 1 : clamp((innerHeight * .62 - end.getBoundingClientRect().top) / (innerHeight * 1.35));
    if (goal !== q) {
      q = q < 0 ? goal : chase(q, goal, now - lastFrame, .012);
      const grow = land(part(q, 0, .3)), wide = morph(part(q, .22, .95)), far = Math.hypot(B.x, B.y) + 40;
      blue.style.clipPath = wide >= .999 ? "none" : `circle(${lerp(B.r * 1.66 * grow, far, wide).toFixed(1)}px at ${B.x}px ${B.y}px)`;
      disc.style.scale = Math.max(.001, grow);
    }
    lastFrame = now;
    const run = still ? 1 : morph(part(q, .4, .98));
    wire.step(now); if (!wire.awake && drawn === B && run === sent) return; drawn = B; sent = run;
    let d = ""; const x1 = lerp(-30, B.x - B.r + 4, run);
    for (let i = 0; i < N; i++) { const f = i / (N - 1); d += (i ? "L" : "M") + (lerp(-20, x1, f)).toFixed(1) + " " + (B.y + wire.u[i]).toFixed(1); }
    path.setAttribute("d", d);
  });
  let py = null;
  stage.addEventListener("pointermove", e => {
    if (still || q < .97) return; const s = stage.getBoundingClientRect(), x = e.clientX - s.left, y = e.clientY - s.top - B.y;
    if (py !== null && py * y < 0 && x < B.x - B.r) wire.hit(clamp((x + 20) / (B.x - B.r + 24)) * (N - 1), clamp((y - py) * .09, -5, 5), 7);
    py = y;
  }, { passive: true });
})();

/* ---------- 8. Top bar ---------- */
(() => {
  const bar = $(".bar"), rooms = document.documentElement.classList.contains("colour") ? $$(".client, .tools, .end") : []; let last = scrollY, gone = false, room;
  movers.add(() => {
    if (rooms.length) { const r = rooms.findLast(e => e.getBoundingClientRect().top < 40); if (r !== room) { room = r; bar.style.setProperty("--at", r ? r.matches(".end") ? "transparent" : getComputedStyle(r).getPropertyValue("--bg") : "var(--hero)"); } }
    const y = scrollY; const past = still ? y > innerHeight * .8 : y > innerHeight * .55;
    if (Math.abs(y - last) > 6 || !past) { gone = past && y > last; last = y; bar.classList.toggle("past", past); bar.classList.toggle("away", gone); }
  });
})();
})();
