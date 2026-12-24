/* The page with the 2024/2025 projects. Nothing is asked from the YouTube player until a cover is clicked. */
(() => {
"use strict";
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
if (still) document.documentElement.classList.add("still");
const el = document.querySelector(".theatre"), dark = el.querySelector(".dark"), screen = el.querySelector(".screen"), shut = el.querySelector(".shut");
const MORPH = "cubic-bezier(.396, .008, .016, .986)", TIME = still ? 0 : 620;
let from = null, busy = false, was = "";

const place = () => { // as large as the window allows, with room for the close button
  const tall = from.classList.contains("tall"), r = tall ? 9 / 16 : 16 / 9, W = innerWidth, H = innerHeight, side = W > H ? 76 : 0;
  const w = Math.min(W - side * 2, (H - (W > H ? 40 : 148)) * r), h = w / r;
  const box = { x: (W - w) / 2, y: (H - h) / 2, w, h };
  Object.assign(screen.style, { left: box.x + "px", top: box.y + "px", width: w + "px", height: h + "px" });
  return box;
};
const move = open => {
  const a = from.getBoundingClientRect(), b = place(), small = { transform: `translate(${a.left - b.x}px, ${a.top - b.y}px) scale(${a.width / b.w}, ${a.height / b.h})` }, big = { transform: "none" };
  const o = { duration: TIME, easing: MORPH, fill: "both" };
  dark.animate([{ opacity: open ? 0 : 1 }, { opacity: open ? 1 : 0 }], { duration: TIME * .7, fill: "both" });
  shut.animate([{ opacity: open ? 0 : 1 }, { opacity: open ? 1 : 0 }], { duration: TIME * .7, fill: "both" });
  return screen.animate(open ? [small, big] : [big, small], o).finished;
};
const open = async a => {
  if (el.open || busy) return;
  busy = true; from = a; was = document.documentElement.style.overflow;
  const pic = a.querySelector("img").cloneNode(), film = document.createElement("iframe");
  pic.alt = ""; pic.loading = "eager";
  film.title = a.getAttribute("aria-label").replace(/^Play /, ""); film.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture"; film.allowFullscreen = true;
  film.referrerPolicy = "strict-origin-when-cross-origin"; film.style.opacity = 0;
  film.src = `https://www.youtube-nocookie.com/embed/${a.dataset.video}?autoplay=1&playsinline=1&rel=0`;
  film.addEventListener("load", () => { film.style.opacity = 1; });
  screen.replaceChildren(pic, film);
  el.showModal(); document.documentElement.style.overflow = "hidden"; shut.focus({ preventScroll: true });
  await move(true); busy = false;
};
const close = async () => {
  if (!el.open || busy) return;
  busy = true; const film = screen.querySelector("iframe"); if (film) film.remove(); // stops the sound at once
  await move(false);
  el.close(); screen.replaceChildren(); document.documentElement.style.overflow = was; from.focus({ preventScroll: true }); busy = false;
};
document.querySelectorAll("[data-video]").forEach(a => {
  const b = document.createElement("span"); b.className = "go"; b.setAttribute("aria-hidden", "true"); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8.6 5.6v12.8L19 12z"/></svg>'; a.append(b);
  a.addEventListener("click", e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); open(a); });
});
shut.addEventListener("click", close); dark.addEventListener("click", close);
el.addEventListener("cancel", e => { e.preventDefault(); close(); });
addEventListener("resize", () => { if (el.open && !busy) place(); });
})();
