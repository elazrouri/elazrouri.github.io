/* The 3D of the colourful version: glossy plastic, glass and chrome, drawn live with WebGL. No libraries.
   1 maths   2 meshes   3 materials   4 the logo   5 the small scenes   6 drawing */
(() => {
"use strict";
const root = document.documentElement; if (!root.classList.contains("colour")) return;
const still = root.classList.contains("still"), $$ = s => [...document.querySelectorAll(s)];
const canvas = document.createElement("canvas"); canvas.className = "three"; canvas.setAttribute("aria-hidden", "true");
const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
if (!gl) return; // the flat logo stays
document.body.append(canvas); root.classList.add("gl");

/* ---------- 1. Maths ---------- */
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, part = (v, a, b) => clamp((v - a) / (b - a));
const smooth = t => t * t * (3 - 2 * t), land = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 1.55 * (t - 1) ** 3 + .55 * (t - 1) ** 2;
const bezier = (x1, y1, x2, y2) => { const f = (a, b, t) => ((1 - 3 * b + 3 * a) * t + 3 * b - 6 * a) * t * t + 3 * a * t; return x => { if (x <= 0) return 0; if (x >= 1) return 1; let a = 0, b = 1, t = x; for (let i = 0; i < 20; i++) { f(x1, x2, t) < x ? a = t : b = t; t = (a + b) / 2; } return f(y1, y2, t); }; };
const snap = bezier(.088, .864, .151, .873), morph = bezier(.396, .008, .016, .986);
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const turn = (x, y, z) => { const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z); // columns of Rz·Ry·Rx
  return [c * e, c * f, -d, b * d * e - a * f, b * d * f + a * e, b * c, a * d * e + b * f, a * d * f - b * e, a * c]; };
const C = { blue: "#0a46ff", deep: "#013ce9", sky: "#35c8ff", mint: "#7af5d8", green: "#00c853", lime: "#b4f02d", yellow: "#ffd21f", orange: "#ff7a1a", coral: "#ff4f42", pink: "#ff3d9a", rose: "#ff9ad0", violet: "#7a4dff", lilac: "#c9b2ff", white: "#ffffff" };
for (const k in C) C[k] = rgb(C[k]);

/* ---------- 2. Meshes ---------- */
// A tube along points P, thickness R. Lobes make ribs. Written into one Float32Array: position, normal, (along, groove)
function sweep(P, R, o = {}) {
  const n = P.length, sides = o.sides || 32, lobes = o.lobes || 0, depth = o.depth || 0, twist = o.twist || 0, phase = o.phase || 0, closed = o.closed, capA = o.capA || "flat", capB = o.capB || "flat";
  const rr = i => typeof R === "number" ? R : R[i], rings = [], T = [];
  for (let i = 0; i < n; i++) { const a = P[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], z = (b[2] || 0) - (a[2] || 0), l = Math.hypot(x, y, z) || 1; T.push([x / l, y / l, z / l]); }
  let B = [0, 0, 1]; if (Math.abs(T[0][2]) > .9) B = [0, 1, 0];
  const frame = i => { const t = T[i]; let nx = B[1] * t[2] - B[2] * t[1], ny = B[2] * t[0] - B[0] * t[2], nz = B[0] * t[1] - B[1] * t[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; B = [t[1] * nz - t[2] * ny, t[2] * nx - t[0] * nz, t[0] * ny - t[1] * nx]; return [nx, ny, nz, ...B]; };
  const add = (i, f, push, k, lean, v) => rings.push([P[i], f, T[i], push, k, lean, v]);
  const cap = (i, f, dir, kind, v) => { const r = rr(i), s = dir < 0 ? [] : null, list = [];
    if (kind === "round") for (let q = 0; q <= 7; q++) { const a = q / 7 * Math.PI / 2; list.push([Math.sin(a) * r, Math.cos(a) * r, Math.sin(a)]); }
    else { const e = r * .16; for (let q = 0; q <= 4; q++) { const a = q / 4 * Math.PI / 2; list.push([Math.sin(a) * e - e, r - e + Math.cos(a) * e, Math.sin(a)]); } list.push([0, r - e, 1], [0, r * .5, 1], [0, 0, 1]); }
    (dir < 0 ? list.reverse() : list).forEach(([p, k, l]) => add(i, f, p * dir, Math.max(k, 1e-4), l * dir, v)); };
  for (let i = 0; i < n; i++) { const f = frame(i), v = i / (n - 1) * (o.along || 1);
    if (!closed && i === 0) cap(0, f, -1, capA, 0); else if (!closed && i === n - 1) cap(i, f, 1, capB, o.along || 1); else add(i, f, 0, rr(i), 0, v); }
  const M = rings.length, S = sides + 1, out = o.into && o.into.length >= M * S * 8 ? o.into : new Float32Array(M * S * 8); let w = 0;
  for (let i = 0; i < M; i++) { const [c, f, t, push, k, lean, v] = rings[i], tw = phase + twist * v, side = Math.sqrt(Math.max(0, 1 - lean * lean));
    for (let j = 0; j < S; j++) { const a = j / sides * TAU; let q = 1, dq = 0, g = 1;
      if (lobes) { const h = (a - tw) * lobes / 2, cs = Math.cos(h); g = Math.abs(cs); const u = cs * cs + .035, m = Math.sqrt(u); q = 1 - depth + depth * m; dq = -depth * lobes / 2 * cs * Math.sin(h) / m; } // smooth ribs with a soft groove
      const ca = Math.cos(a), sa = Math.sin(a), x = ca * q * k, y = sa * q * k; let nx = q * ca + dq * sa, ny = q * sa - dq * ca; const l = Math.hypot(nx, ny); nx = nx / l * side; ny = ny / l * side;
      out[w++] = c[0] + f[0] * x + f[3] * y + t[0] * push; out[w++] = c[1] + f[1] * x + f[4] * y + t[1] * push; out[w++] = (c[2] || 0) + f[2] * x + f[5] * y + t[2] * push;
      out[w++] = f[0] * nx + f[3] * ny + t[0] * lean; out[w++] = f[1] * nx + f[4] * ny + t[1] * lean; out[w++] = f[2] * nx + f[5] * ny + t[2] * lean; out[w++] = v; out[w++] = lobes ? g : 1; } }
  return { data: out, used: w, M, S, closed };
}
const strips = new Map();
const strip = (M, S, closed) => { const key = `${M},${S},${closed ? 1 : 0}`; if (!strips.has(key)) { const I = [], end = closed ? M : M - 1; for (let i = 0; i < end; i++) for (let j = 0; j < S - 1; j++) { const a = i * S + j, b = (i + 1) % M * S + j; I.push(a, b, a + 1, a + 1, b, b + 1); } const buf = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW); strips.set(key, [buf, I.length]); } return strips.get(key); };
class Mesh {
  constructor(s) { this.vao = gl.createVertexArray(); this.vbo = gl.createBuffer(); this.dyn = !!s; if (s) this.set(s); }
  set(s) { const [ib, count] = strip(s.M, s.S, s.closed); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, s.data.subarray(0, s.used), gl.DYNAMIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([i, n, at]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, at); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bindVertexArray(null); this.count = count; this.into = s.data; return this; }
  raw(data, index) { gl.bindVertexArray(this.vao); if (!this.ibo) this.ibo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([i, n, at]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, at); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); gl.bindVertexArray(null); this.count = index.length; return this; }
}
const M = {}, line = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1), i));
const roundPath = (hw, hh, r) => { r = Math.min(r, hw, hh); const P = []; for (let c = 0; c < 4; c++) for (let i = 0; i <= 26; i++) { const a = c * Math.PI / 2 + i / 26 * Math.PI / 2, sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1; if (i === 0 && P.length && r >= hw - .01 && r >= hh - .01) continue; P.push([sx * (hw - r) + Math.cos(a) * r, sy * (hh - r) + Math.sin(a) * r]); } if (r >= hw - .01 && r >= hh - .01) P.pop(); return P; };
M.ball = new Mesh(sweep([[0, -1e-3, 0], [0, 1e-3, 0]], 1, { sides: 40, capA: "round", capB: "round" }));
M.ball.set((() => { const n = 28, S = 45, d = new Float32Array(n * S * 8); let w = 0; for (let i = 0; i < n; i++) { const a = i / (n - 1) * Math.PI; for (let j = 0; j < S; j++) { const b = j / (S - 1) * TAU, x = Math.sin(a) * Math.cos(b), y = -Math.cos(a), z = -Math.sin(a) * Math.sin(b); d.set([x, y, z, x, y, z, i / (n - 1), 1], w); w += 8; } } return { data: d, used: w, M: n, S }; })());
M.ring = new Mesh(sweep(line(72, (_, i) => [Math.cos(i / 72 * TAU) * .72, Math.sin(i / 72 * TAU) * .72]), .27, { closed: true, sides: 28 }));
M.rod = new Mesh(sweep(line(6, t => [0, t * 2 - 1, 0]), .1, { sides: 32, capA: "round", capB: "round" }));
M.bar = new Mesh(sweep(line(6, t => [0, t * 2 - 1, 0]), .1, { sides: 32 }));
M.pin = new Mesh(sweep(line(14, t => [0, t, 0]), line(14, t => .004 + .05 * t), { sides: 24, capA: "flat", capB: "round" }));
M.arch = new Mesh(sweep([...line(8, t => [-.55, -.75 + t * .7]), ...line(40, t => [-Math.cos(t * Math.PI) * .55, -.05 + Math.sin(t * Math.PI) * .55]), ...line(8, t => [.55, -.05 - t * .7])].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-4), .34, { sides: 64, lobes: 5, depth: .3, phase: .3 }));
M.spring = new Mesh(); M.graph = new Mesh(); M.ease = new Mesh();
const coil = (k, turns = 5) => sweep(line(210, t => { const a = t * turns * TAU, y = t * 2 - 1; return [Math.cos(a) * .5, y * k, Math.sin(a) * .5]; }), .125, { sides: 20, capA: "round", capB: "round", into: M.spring.into });
{ // a star of long thin points, like a cartoon flash
  const star = (n, seed, inner, h) => { const V = [], I = []; let q = seed; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
    const tips = line(n, (_, i) => { const a = (i + (rnd() - .5) * .34) / n * TAU; return [a, i % 2 ? .6 + rnd() * .14 : .84 + rnd() * .16]; }), G = 12;
    const at = (i, s, r) => { const [a0, l0] = tips[i], [a1] = tips[(i + 1) % n], a = i === n - 1 ? a1 + TAU : a1, vA = (a0 + a) / 2, T = [Math.cos(a0) * l0, Math.sin(a0) * l0], W = [Math.cos(vA) * inner, Math.sin(vA) * inner]; return [lerp(T[0], W[0], s) * r, lerp(T[1], W[1], s) * r, h * (1 - r ** 1.5) * lerp(1, 1 - .5 * smooth(r), s) + .01]; };
    const at2 = (i, s, r) => { const [a1, l1] = tips[(i + 1) % n], [a0] = tips[i], a = i === n - 1 ? a1 + TAU : a1, vA = (a0 + a) / 2, T = [Math.cos(a) * l1, Math.sin(a) * l1], W = [Math.cos(vA) * inner, Math.sin(vA) * inner]; return [lerp(W[0], T[0], s) * r, lerp(W[1], T[1], s) * r, h * (1 - r ** 1.5) * lerp(1 - .5 * smooth(r), 1, s) + .01]; };
    for (const back of [1, -1]) for (let i = 0; i < n; i++) for (const f of [at, at2]) { const b = V.length / 8, K = 5;
      for (let r = 0; r <= G; r++) for (let s = 0; s <= K; s++) { const R = Math.max(.02, r / G), u = s / K, p = f(i, u, R), e = .01, a = f(i, u, R + e), c = f(i, u + e, R), x = a.map((v, k) => v - p[k]), y = c.map((v, k) => v - p[k]); let N = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const l = Math.hypot(...N) || 1; if (N[2] < 0) N = N.map(v => -v); V.push(p[0], p[1], p[2] * back, N[0] / l, N[1] / l, N[2] / l * back, R, 1); }
      for (let r = 0; r < G; r++) for (let s = 0; s < K; s++) { const a = b + r * (K + 1) + s, c = a + K + 1; I.push(a, c, a + 1, a + 1, c, c + 1); } }
    return new Mesh().raw(new Float32Array(V), new Uint16Array(I)); };
  M.star = star(18, 7, .4, .26); M.star2 = star(18, 7, .36, .2); M.star3 = star(14, 91, .34, .2);
}
let loaded = false;
fetch("js/shapes.bin").then(r => r.arrayBuffer()).then(b => { for (const [name, [at, n, k]] of Object.entries(window.SHAPES)) { const p = new Int16Array(b, at, n * 6), q = new Int8Array(b, at, n * 12), V = new Float32Array(n * 8);
  for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) { V[i * 8 + a] = p[i * 6 + a] / 32767 * 1.2; V[i * 8 + 3 + a] = q[i * 12 + 8 + a] / 127; } V[i * 8 + 6] = V[i * 8 + 1] * .5 + .5; V[i * 8 + 7] = 1; }
  M[name] = new Mesh().raw(V, new Uint16Array(b.slice(at + n * 12, at + n * 12 + k * 2))); } loaded = true; }).catch(() => { M.key = M.ball; });

/* ---------- 3. Materials ---------- */
const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU;
uniform mat3 uR; uniform vec4 uO; uniform vec3 uS; uniform vec2 uV; out vec3 vP, vN; out vec2 vU;
void main(){ vec3 p = uR*(aP*uS)*uO.w + uO.xyz; vP = p; vN = uR*(aN/uS); vU = aU; gl_Position = vec4(p.xy*2./uV, -p.z/6000., 1.); }`;
const FS = `#version 300 es
precision highp float; in vec3 vP, vN; in vec2 vU; out vec4 o;
uniform vec3 uA, uB, uC; uniform int uM; uniform vec2 uV; uniform sampler2D uScene; uniform float uK;
float box(vec3 d, vec3 c, vec2 s, float r){ vec3 z=normalize(c), x=normalize(cross(vec3(0,1,.01),z)), y=cross(z,x); float k=dot(d,z); if(k<=0.) return 0.; vec2 q=abs(vec2(dot(d,x),dot(d,y))/k); vec2 e=smoothstep(s+r,s-r,q); return e.x*e.y; }
float lamps(vec3 d, float r){ return box(d,vec3(-.35,.95,.75),vec2(.62,.26),r)*1. + box(d,vec3(-1.,.05,.55),vec2(.13,.75),r)*.75 + box(d,vec3(1.,-.25,.5),vec2(.16,.5),r)*.5; }
vec3 rainbow(float t){ return .5+.5*cos(6.2832*(t+vec3(.0,.33,.62))); }
void main(){
  vec3 N=normalize(vN), V=normalize(vec3(-vP.xy/1900.,1.)); if(dot(N,V)<0.) N=-N; vec3 R=reflect(-V,N); float nv=clamp(dot(N,V),0.,1.), fr=pow(1.-nv,5.), t=clamp(vU.x,0.,1.);
  vec3 a = t<.5 ? mix(uA,uB,smoothstep(0.,1.,t*2.)) : mix(uB,uC,smoothstep(0.,1.,t*2.-1.));
  float li = smoothstep(-.35,.95,dot(N,normalize(vec3(-.35,.8,.6)))), ao = mix(.62,1.,smoothstep(0.,.55,vU.y));
  if(uM==0){ // glossy plastic: shadows go deeper in colour, never grey
    vec3 deep = pow(a,vec3(1.75))*.86, c = mix(deep, a*1.03+.02, li); c = mix(pow(c,vec3(1.35)), c, ao);
    c += a*.2*pow(1.-nv,2.5); c = mix(c, vec3(1.), clamp(lamps(R,.10)*(.34+fr)*ao,0.,.92)); c += vec3(.9,.95,1.)*fr*.28;
    o = vec4(c,1.); return; }
  if(uM==3){ // satin plastic
    vec3 deep = pow(a,vec3(1.6))*.9, c = mix(deep, a*1.02+.03, li); c += a*.24*pow(1.-nv,2.); c = mix(c, vec3(1.), lamps(R,.55)*.3); o = vec4(c,1.); return; }
  if(uM==1){ // chrome in a white room with a little colour in it
    float y=R.y; vec3 c = mix(vec3(.93,.95,.99), vec3(1.), smoothstep(.1,.8,y)); c = mix(c, vec3(.30,.32,.40), smoothstep(.16,-.02,y)*smoothstep(-.62,-.12,y));
    c = mix(c, uA, .5*smoothstep(-.2,-.75,y)); c = mix(c, uB, .45*smoothstep(.15,.95,R.x)); c = mix(c, uC, .4*smoothstep(-.2,-.95,R.x)); c = mix(c, vec3(1.), clamp(lamps(R,.05),0.,1.)); o = vec4(c,1.); return; }
  // glass: bends what is behind it, thicker in the middle of the tube, thin rainbow at the edge
  vec2 px = vP.xy/uV+.5; vec2 off = -N.xy*uK/uV*(1.-nv*.25); vec3 back; { vec4 s0=textureLod(uScene,px+off*.92,1.2), s1=textureLod(uScene,px+off,1.2), s2=textureLod(uScene,px+off*1.08,1.2); back=vec3(s0.r+1.-s0.a,s1.g+1.-s1.a,s2.b+1.-s2.a); }
  vec3 T = refract(-V,N,.7); float core = smoothstep(.1,.95,nv);
  vec3 tint = pow(a, vec3(mix(.35,1.05,core))), c = back*tint;
  c = mix(c, a*mix(.78,1.1,li), .42*ao); c += vec3(1.)*box(T,vec3(.25,-.85,-.8),vec2(.5,.16),.2)*.34; c += a*box(T,vec3(-.5,.6,-.9),vec2(.7,.1),.18)*.4;
  c = mix(c, mix(vec3(1.),rainbow(nv*1.3+N.y*.35+t*1.5),.38), pow(1.-nv,2.2)*.62); c *= mix(.8,1.,ao);
  c = mix(c, vec3(1.), clamp(lamps(R,.05)*(.62+fr),0.,.97)); o = vec4(c,1.);
}`;
const program = (v, f) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); return p; };
const prog = program(VS, FS), U = Object.fromEntries(["uR", "uO", "uS", "uV", "uA", "uB", "uC", "uM", "uScene", "uK"].map(k => [k, gl.getUniformLocation(prog, k)]));
const PLASTIC = 0, CHROME = 1, GLASS = 2, SATIN = 3, HOLE = 9;

const tex = gl.createTexture(), depth = gl.createRenderbuffer(), fbo = gl.createFramebuffer();
let vw = 0, vh = 0, dpr = 1, tw = 0, th = 0;
const resize = () => {
  const w = root.clientWidth, h = canvas.offsetHeight, d = Math.min(2, devicePixelRatio || 1, Math.max(1, Math.sqrt(3.4e6 / (w * h)))); if (w === vw && h === vh && d === dpr) return; vw = w; vh = h; dpr = d;
  canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr); tw = Math.round(vw * dpr / 2); th = Math.round(vh * dpr / 2);
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, tw, th);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
};
// The list of things to draw this frame. x and y are page pixels from the top left of the window
let list = [];
const draw = (mesh, mat, cols, x, y, z, s, r = [0, 0, 0], o = {}) => { if (!mesh || !mesh.count || s <= .001) return; if (o.reach !== 0) { const e = s * (o.reach || 1.3); if (x < -e || x > vw + e || y < -e || y > vh + e) return; } list.push({ mesh, mat, cols, x: x - vw / 2, y: vh / 2 - y, z, s, r: r.length === 9 ? r : turn(...r), sq: o.sq || [1, 1, 1], k: o.k || 40, alone: o.alone }); if (mesh === M.key) draw(M.keylight, mat, cols.map(pale), x, y, z, s, r, o); };
const pale = c => c.map(v => lerp(v, 1, .58));

/* ---------- 4. The logo ---------- */
const S_LINE = window.LOGO.sLine;
// name, x and y (parts of the window), size (part of its width), how near it is, material, colours, turn
const FLOATS = [
  ["ease", .59, .83, .088, 1.25],
  ["star", .655, .27, .058, 1.5],
  ["spring", .435, .535, .05, 1.2],
  ["play", .505, .655, .034, 1.7, PLASTIC, [C.coral, C.orange, C.yellow], [.3, .5, .1]],
  ["coin", .795, .70, .032, 1.4, PLASTIC, [C.sky, C.sky, C.mint], [.5, -.55, .3]],
  ["cross", .115, .205, .03, 1.6, CHROME, [C.lilac, C.sky, C.rose], [.5, .6, .2]],
  ["ball", .375, .50, .013, 1.8, PLASTIC, [C.green, C.lime, C.lime], [0, 0, 0]],
  ["ball", .565, .215, .011, 2, PLASTIC, [C.pink, C.rose, C.rose], [0, 0, 0]],
  ["ball", .785, .27, .011, 1.3, PLASTIC, [C.sky, C.sky, C.mint], [0, 0, 0]],
];
const PHONE = { star: [.76, .5, .11, 0], coin: [.46, .28, .06, 0], cross: [.18, .62, .055, 0], ease: [.74, .5, .14, 1], spring: [.17, .5, .085, 1], play: [.43, .42, .055, 1] }; // x, place in the band, size, band above or below
const meshS = new Mesh(), meshM = new Mesh(), meshO = new Mesh(), meshStem = new Mesh(sweep(line(6, t => [0, 50 - t * 100]), 11.6, { sides: 40 }));
meshS.set(sweep(S_LINE.map(([x, y]) => [x - 41, 103 - y]), 11.4, { sides: 36 }));
const starSet = (x, y, z, s, spin, k = 1) => { // three stars, one on the other, with pins flying off
  draw(M.star, PLASTIC, [C.yellow, C.lime, C.green], x, y, z, s, [.12, .1, spin]);
  draw(M.star2, PLASTIC, [C.rose, C.pink, C.rose], x, y, z + s * .14, s * .64, [.12, .1, spin + .1]);
  draw(M.star3, PLASTIC, [C.white, C.mint, C.sky], x, y, z + s * .26, s * .3, [.12, .1, spin - .1]);
};
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener("pointermove", e => { if (e.pointerType === "mouse") { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
let burstFrom = 0, keyFrom = 0, peak = null, ringWas = ""; const hole = new Mesh(), keyAt = [];
const wordsEl = document.querySelector(".words"), wordsTop = () => wordsEl.offsetTop;
const ends = h => peak || (peak = (() => { const W = h.W, e = W.findLastIndex(([x, y]) => Math.hypot(x - 559, y - 106.5) > 52), way = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  return [[2, 166, 149, 0, 1, 46], [e - 6, ...W[e], ...way(W[e], W[e - 8]), 92]]; })()); // point on the curve, where it is, which way, how long
function hero(time) {
  const h = window.SIMO; if (!h) return; const top = document.querySelector(".stage").getBoundingClientRect().top; if (top < -vh || top > vh) return;
  const { L, cx, cy, kz, t, p } = h, X = x => cx + (x - 559) * kz, Y = y => cy + (y - 106.5) * kz + top, flat = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (p < .7) {
    const [s, dot, i, n] = h.put, one = (q, mesh, mat, cols, size = 1) => q && draw(mesh, mat, cols, X(q[3] + q[0]), Y(q[4] + q[1]), 0, q[2] * kz * size, flat, { reach: 130, k: 40 });
    one(s, meshS, PLASTIC, [C.yellow, C.orange, C.coral]); if (dot && M.key) draw(M.key, PLASTIC, [C.sky, C.sky, C.blue], X(dot[3] + dot[0]), Y(dot[4] + dot[1]), 0, dot[2] * kz * 18 * land(part(t, keyFrom || (keyFrom = t - .001), keyFrom + .4)), [.12 + mouse.y * .2, (still ? .3 : .3 + Math.sin(time * .8) * .22) + mouse.x * .3 + (1 - Math.min(1, dot[2])) * 5, 0]); one(i, meshStem, PLASTIC, [C.lime, C.green, C.green]); one(n, meshStem, GLASS, [C.blue, C.blue, C.deep]);
  }
  if (h.roll > 0 && h.thick >= 6) { // the m: a ribbed glass tube that keeps turning slowly inside
    const N = h.N, P = h.pts.map(([x, y]) => [x - vw / 2, vh / 2 - y - top]), thin = P.filter((_, i) => i % 2 === 0 || i === P.length - 1);
    if (thin.length > 2) { const E = thin.length - 1; if (Math.hypot(thin[E][0] - thin[E - 1][0], thin[E][1] - thin[E - 1][1]) < 1) thin.splice(E - 1, 1);
      meshM.set(sweep(thin, h.thick / 2, { sides: 60, lobes: 5, depth: .3, twist: 4.2, along: P.length / N, phase: still ? 0 : time * .35, into: meshM.into }));
      ends(h).forEach(([k, x0, y0, dx, dy, len], i) => { // a handle on each end of the curve, along its real direction. The last one runs under the o
        if (h.at < k - 1 || h.at < 14) { keyAt[i] = 0; return; } if (!keyAt[i]) keyAt[i] = t; const g = (still ? 1 : land(part(t, keyAt[i], keyAt[i] + .7))) * (1 - smooth(i ? part(p, .02, .2) : part(p, .3, .6))); if (g <= 0) return;
        const l = (i ? len : Math.min(len, Math.max(21, (wordsTop() - L.y) / L.k - y0 - 17))) * g, z = i ? h.thick * .5 + 4 : -2, ax = X(x0), ay = Y(y0), bx = X(x0 + dx * l), by = Y(y0 + dy * l), half = Math.max(1, Math.hypot(bx - ax, by - ay) / 2);
        const cols = i ? [C.lime, C.lime, C.green] : [C.yellow, C.yellow, C.orange]; draw(M.rod, PLASTIC, [cols[0], cols[0], cols[0]], (ax + bx) / 2, (ay + by) / 2, z, half, [0, 0, Math.atan2(ay - by, bx - ax) - Math.PI / 2], { sq: [27 * kz / half, 1, 27 * kz / half], alone: true });
        draw(M.ball, PLASTIC, cols, bx, by, i ? z + 6 : z, 8.5 * kz * Math.min(1.03, g), flat, { alone: true }); });
      draw(meshM, GLASS, [C.blue, C.sky, C.violet], vw / 2, vh / 2, -2 - h.thick * .7, 1, flat, { reach: 0, k: h.thick * 1.6 }); }
  }
  if (h.ball > 0 && h.sw > .4) { // the o: a ball that opens into a ring, then into the frame of the reel
    const O = (Math.min(h.w, h.h) / 2 + h.sw) * h.grow, tr = lerp(O, h.sw / 2, clamp(h.pop, 0, 1.2)), hw = (h.w / 2 + h.sw) * h.grow - tr, hh = (h.h / 2 + h.sw) * h.grow - tr;
    if (h.pop <= 0) draw(M.ball, PLASTIC, [C.pink, C.pink, C.rose], h.bx, h.by + top, 6, O, flat);
    else { const now = [hw, hh, tr, h.rad].map(v => v.toFixed(2)).join(); if (now !== ringWas) { ringWas = now; const edge = roundPath(Math.max(hw, .5), Math.max(hh, .5), Math.max(.5, h.p > .001 ? h.rad + tr : Math.min(hw, hh))), V = new Float32Array((edge.length + 1) * 8), I = []; const inner = roundPath(Math.max(hw - tr, .5), Math.max(hh - tr, .5), h.p > .001 ? Math.max(.5, h.rad) : Math.max(.5, hw - tr)); edge.forEach((_, i) => { const [x, y] = inner[Math.min(i, inner.length - 1)]; V[i * 8 + 8] = x; V[i * 8 + 9] = y; I.push(0, i + 1, (i + 1) % edge.length + 1); }); hole.raw(V, new Uint16Array(I)); meshO.set(sweep(edge, tr, { closed: true, sides: 44, into: meshO.into })); }
      if (h.pop > .5) draw(hole, HOLE, [C.white, C.white, C.white], h.bx, h.by + top, 20 + h.thick, 1, flat, { reach: 0 });
      draw(meshO, PLASTIC, [C.pink, C.pink, C.pink], h.bx, h.by + top, 6 + h.thick * .6, 1, flat, { reach: 0 }); }
  }
  // the small shapes shoot out of the o as it opens
  if (loaded && !burstFrom && t > 1.66) burstFrom = t;
  if (!burstFrom || p > .75) return;
  const phone = vw < 860;
  FLOATS.forEach(([name, px, py, sz, dep, mat, cols, rot], i) => {
    if (phone) { if (!PHONE[name]) return; const [x, y, size, low] = PHONE[name], a = low ? L.y + 200 * L.k : 74, b = low ? wordsTop() : L.y - 6 * L.k; px = x; py = lerp(a, b, y) / L.vh; sz = Math.min(size * L.vw, (b - a) * (name === "ease" ? .42 : .4)) / L.vw; if (sz < .03) return; }
    const g = still ? 1 : land(part(t, burstFrom + i * .035, burstFrom + .85 + i * .035)), go = still ? 1 : snap(part(t, burstFrom + i * .035, burstFrom + 1.15 + i * .035)); if (g <= 0) return;
    const pull = h.zoom ** (dep * .8), hx = L.cx + (px * L.vw - L.cx) * go, hy = L.cy + (py * L.vh - L.cy) * go, sway = still ? 0 : 1, ph = i * 1.7;
    const sx = cx + (hx - L.cx) * pull + mouse.x * -16 * dep + Math.sin(time * .7 + ph) * 3 * sway, sy = cy + (hy - L.cy) * pull + mouse.y * -12 * dep + Math.cos(time * .8 + ph) * 5 * sway + top, sc = sz * L.vw * g * h.zoom ** .8, z = 60 + i * 60, spin = (1 - go) * 4;
    if (name === "ease") return SCENES.ease((mesh, m, c, ax, ay, az, size, r, order, sq) => draw(mesh, m, c, sx + ax * sc, sy - ay * sc, 300 + az * sc, size * sc, r, { sq: sq || [1, 1, 1], reach: 3 }), time);
    if (name === "star") return starSet(sx, sy, 300, sc, .2 + time * .06 * sway + spin * .4);
    if (name === "spring") { M.spring.set(coil(.95 + Math.sin(time * 1.6) * .05 * sway, 4)); return draw(M.spring, PLASTIC, [C.coral, C.orange, C.yellow], sx, sy, z, sc, [.3, spin + time * .25 * sway, -.55]); }
    draw(M[name], mat, cols, sx, sy, z, sc, [rot[0] + mouse.y * .25 + Math.sin(time * .5 + ph) * .12 * sway, rot[1] + mouse.x * .35 + Math.cos(time * .45 + ph) * .16 * sway + spin, rot[2] + spin * .5]);
  });
}

/* ---------- 5. The small scenes: one for each film ---------- */
// u goes up from 0 when the scene comes in. s is where it sits on the screen, -1 bottom to 1 top
const wait = (time, len) => time % len / len;
const PRESETS = [[.396, .008, .016, .986], [.088, .864, .151, .873], [0, .634, .358, .984], [.864, .198, .849, .273]]; // Morph, Snap, Glide, Launch
const arm = (at, x0, y0, x1, y1, thick, z, col) => at(M.rod, PLASTIC, [col, col, col], (x0 + x1) / 2, (y0 + y1) / 2, z, 1, [0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2], 0, [thick / .1, Math.hypot(x1 - x0, y1 - y0) / 2, thick / .1], 1);
const SCENES = {
  rewind(at, time, s) { // the earlier projects: two arrows that press back in time, one after the other
    const c = wait(time, 2.8), push = d => still ? 0 : c < .5 ? morph(part(c, .04 + d, .3 + d)) : 1 - land(part(c, .5 + d, .74 + d));
    [[-.42, 0, C.pink, C.pink, C.rose, 0], [.44, .06, C.sky, C.blue, C.violet, 1]].forEach(([x, d, a, b, e, i]) => at(M.play, PLASTIC, [a, b, e], x - .15 * push(d), 0, i * -.3, .62, [.2 + s * .4, Math.PI - .38 + s * .6, 0], i));
    at(M.key, PLASTIC, [C.yellow, C.yellow, C.orange], .72, .74, .3, .19, [.28, .35 + s, 0], 2, 0, 1); at(M.ball, PLASTIC, [C.lime, C.lime, C.green], -.74, -.66, .4, .13, [0, 0, 0], 2); },
  best(at, time, s) { // the best frames: a star with eight keyframes round it, each one jumping on its own beat of the track (160 bpm)
    const beat = still ? 0 : time / .75, n = Math.floor(beat), hit = still ? 0 : Math.exp(-5 * (beat - n));
    at(M.star, PLASTIC, [C.yellow, C.yellow, C.orange], 0, 0, 0, .56 * (1 + .05 * hit), [.18 + s * .3, -.3 + s * .7, still ? 0 : morph(beat - n) * TAU / 18 + n * TAU / 18], 0);
    at(M.play, PLASTIC, [C.coral, C.coral, C.rose], .015, 0, .42, .25, [.18 + s * .3, -.3 + s * .7, 0], 1, 0, 1);
    [[C.pink, C.rose], [C.sky, C.blue], [C.lime, C.green], [C.violet, C.lilac], [C.coral, C.orange], [C.sky, C.mint], [C.pink, C.violet], [C.green, C.lime]].forEach(([a, b], i) => {
      const k = Math.PI / 2 - i / 8 * TAU, jump = ((n % 8) + 8) % 8 === i ? hit : 0, r = .84 + .1 * jump;
      at(M.key, PLASTIC, [a, a, b], Math.cos(k) * r, Math.sin(k) * r, .2, .14 * (1 + .45 * jump), [.28, .35 + jump * 1.1, 0], i * .5 + 1, 0, 1); }); },
  play(at, time, s) { // a play button over its timeline
    at(M.rod, CHROME, [C.lilac, C.sky, C.rose], 0, -.82, .2, .92, [0, 0, Math.PI / 2], 0, [.5, 1, .5], 1); [[-.62, C.pink, C.rose], [-.08, C.lime, C.green], [.6, C.sky, C.blue]].forEach(([x, a, b], i) => at(M.key, PLASTIC, [a, a, b], x, -.82, .4, .19, [.28, .35 + s, 0], i + 1, 0, 1));
    at(M.play, PLASTIC, [C.coral, C.orange, C.yellow], 0, .14, 0, .68, [.22 + s * .5, -.42 + s * .9, 0]);
    at(M.ring, CHROME, [C.lilac, C.sky, C.rose], -.64, .66, .5, .26, [.7 + s, .5 + time * .4, 0], 1); at(M.ball, PLASTIC, [C.sky, C.sky, C.mint], .72, .52, .3, .15, [0, 0, 0], 2); },
  graph(at, time, s) { // Retti's subject: a retention curve that drops, and the ball that finds the second it does
    const f = x => .74 - 1.5 * smooth(part(x, .16, .62)) * .72 - .22 * x + .1 * Math.sin(x * 7) * (1 - x); if (!M.graph.count) M.graph.set(sweep(line(120, t => [t * 1.9 - .95, f(t)]), .15, { sides: 80, lobes: 5, depth: .3, twist: 5, capA: "round", capB: "round" }));
    at(M.graph, GLASS, [C.sky, C.blue, C.violet], 0, 0, 0, 1, [0, 0, 0], 0, 0, 1); [[.1, C.lime, C.green], [.93, C.yellow, C.orange]].forEach(([k, a, b]) => at(M.key, PLASTIC, [a, a, b], k * 1.9 - .95, f(k), .5, .24, [.28, .35 + s * .6, 0], 1, 0, 1)); const c = wait(time, 5.2), q = still ? .4 : c < .5 ? morph(c * 2) : 1 - morph(c * 2 - 1), x = lerp(.2, .8, q), e = .01, nx = -(f(x + e) - f(x - e)), ny = 2 * e * 1.9, l = Math.hypot(nx, ny);
    at(M.ball, PLASTIC, [C.pink, C.pink, C.rose], x * 1.9 - .95 + nx / l * .33, f(x) + ny / l * .33, .1, .19, [0, 0, -q * 9], 1); at(M.coin, PLASTIC, [C.coral, C.orange, C.yellow], .6, .5, .3, .2, [.5, -.5 - s, .3], 2); },
  chat(at, time, s) { at(M.bubble, PLASTIC, [C.green, C.green, C.lime], .12, .16, 0, .82, [.12 + s * .4, -.36 + s * .8, 0]); at(M.bubble, PLASTIC, [C.violet, C.pink, C.rose], -.5, -.52, .7, .48, [.1 + s * .3, Math.PI + .4 + s * .8, 0], 1); at(M.ball, PLASTIC, [C.yellow, C.yellow, C.orange], .78, -.6, .4, .14, [0, 0, 0], 2); },
  sliders(at, time) { // the niche filter: three sliders that keep changing their minds, on his Morph curve
    [[C.pink, C.pink, C.rose, .2, .8], [C.yellow, C.yellow, C.orange, .85, .3], [C.sky, C.blue, C.sky, .35, .65]].forEach(([a, b, c, f, g], i) => { const q = wait(time + i * .55, 4.4), e = still ? 0 : q < .5 ? morph(part(q, .1, .45)) : 1 - morph(part(q, .6, .95)), x = lerp(f, g, e) * 1.5 - .75, y = .58 - i * .58;
      at(M.rod, CHROME, [C.lilac, C.sky, C.rose], 0, y, 0, .92, [0, 0, Math.PI / 2], i, 0, 1); at(M.ball, PLASTIC, [a, b, c], x, y, .1, .235, [0, 0, -x * 4], i, 0, 1); }); },
  launch(at, time) { // a spring that throws a ball: the light bounce of a launch
    const c = still ? .1 : wait(time, 2.6), press = c < .3 ? 1 - .5 * morph(c / .3) : .5 + .5 * land(part(c, .3, .46)), fly = part(c, .33, .97), up = c < .33 ? 0 : 4 * fly * (1 - fly), base = -.98, topY = base + 1.15 * press;
    M.spring.set(coil(1, 4)); at(M.spring, PLASTIC, [C.coral, C.orange, C.yellow], -.05, base + .575 * press, 0, .62, [.16, .3, 0], 0, [1, .93 * press, 1], 1); at(M.ball, PLASTIC, [C.violet, C.violet, C.pink], -.05, topY + .27 + up * .62, .1, .25, [0, 0, 0], 1);
    at(M.coin, PLASTIC, [C.sky, C.sky, C.mint], .68, .25, .4, .24, [.5, -.5, .3], 2); at(M.cross, CHROME, [C.lilac, C.sky, C.rose], -.72, .35, .4, .22, [.5 + time * .2, .6, .2], 3); },
  ease(at, time) { // the graph editor: two keyframes, their handles, and a curve that moves between his Flow presets
    const c = still ? 0 : time / 2.8, a = PRESETS[Math.floor(c) % PRESETS.length], b = PRESETS[(Math.floor(c) + 1) % PRESETS.length], e = still ? 0 : morph(part(c % 1, .42, .95)), [x1, y1, x2, y2] = a.map((v, i) => lerp(v, b[i], e)), X = x => x * 1.4 - .7, Y = y => y * 1.24 - .62;
    M.ease.set(sweep(line(80, t => { const u = 1 - t; return [X(3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3), Y(3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3)]; }), .092, { sides: 30, into: M.ease.into }));
    at(M.ease, PLASTIC, [C.pink, C.violet, C.blue], 0, 0, 0, 1, [0, 0, 0], 0, 0, 1);
    for (const [kx, ky, hx, hy, k1, k2, h1, h2] of [[0, 0, x1, y1, C.yellow, C.orange, C.pink, C.rose], [1, 1, x2, y2, C.lime, C.green, C.sky, C.blue]]) { arm(at, X(kx), Y(ky), X(hx), Y(hy), .026, .3, h1); at(M.ball, PLASTIC, [h1, h1, h2], X(hx), Y(hy), .32, .085, [0, 0, 0], 0, 0, 1); at(M.key, PLASTIC, [k1, k1, k2], X(kx), Y(ky), .4, .25, [.3, .35, 0], 0, 0, 1); }
    at(M.cursor, PLASTIC, [C.coral, C.coral, C.orange], X(x2) + .15, Y(y2) - .24, .9, .27, [.2, -.3, 0], 0, 0, 1); // the cursor drags the second handle
    },
  layers(at, time) { // a timeline: three layers, their keyframes, and the playhead
    const c = still ? .4 : wait(time, 4.6), q = c < .7 ? morph(part(c, .04, .64)) : 1 - morph(part(c, .72, .98)), px = lerp(-.86, .86, q);
    [[-.30, .92, .5, [-.62, .02, .58], C.violet, C.lilac], [-.08, .7, 0, [-.5, .3], C.sky, C.blue], [.16, .74, -.5, [-.32, .2, .72], C.pink, C.coral]].forEach(([x, len, y, keys, a, b], i) => {
      at(M.bar, PLASTIC, [a, a, b], x + (i === 0 ? .26 : i === 1 ? -.1 : 0), y, 0, 1, [0, 0, Math.PI / 2], i, [1.45, len * (i === 0 ? .78 : 1), 1.45], 1);
      keys.forEach(k => { const hit = still ? 0 : Math.max(0, 1 - Math.abs(px - k) / .13); at(M.key, PLASTIC, [C.yellow, C.yellow, C.orange], k, y, .35, .155 * (1 + .28 * smooth(hit)), [.28, .32 + hit * .9, 0], i, 0, 1); }); });
    at(M.rod, PLASTIC, [C.coral, C.coral, C.coral], px, .04, .7, .9, [0, 0, 0], 0, [.3, 1, .3], 1); at(M.ball, PLASTIC, [C.coral, C.coral, C.orange], px, .95, .7, .1, [0, 0, 0], 0, 0, 1); },
finale(at, time, s, W) { // the ending: a motion path over the headline, a keyframe at each end, and a play button that flies along it
    const small = W < 1.5, X = W - (small ? .2 : .36), H = small ? 1.5 : 1.42, px = u => -Math.cos(u * Math.PI) * X, py = u => (small ? -.84 : -.66) + Math.sin(u * Math.PI) * H, n = small ? 17 : 27;
    const c = wait(time, 6.4), u = still ? .5 : lerp(.18, .82, c < .5 ? morph(part(c, .04, .46)) : 1 - morph(part(c, .54, .96))), hues = [C.pink, C.coral, C.orange, C.yellow, C.lime, C.green, C.sky, C.blue, C.violet];
    const hue = t => { const f = clamp(t) * (hues.length - 1), a = Math.min(hues.length - 2, Math.floor(f)); return hues[a].map((v, i) => lerp(v, hues[a + 1][i], f - a)); };
    for (let i = 1; i < n; i++) { const t = i / n, k = lerp(t, smooth(t), .75), near = Math.max(0, 1 - Math.abs(k - u) / .13); at(M.ball, PLASTIC, [hue(k), hue(k), hue(k + .1)], px(k), py(k), -.2, (small ? .042 : .054) * (1 + .5 * smooth(near)), [0, 0, 0], 1 + t * 6, 0, 1); } // close together where it is slow, far apart where it is fast
    [[0, C.pink, C.rose], [1, C.sky, C.blue]].forEach(([k, a, b]) => at(M.key, PLASTIC, [a, a, b], px(k), py(k), .5, small ? .25 : .29, [.28, (k ? -.4 : .4) + s, 0], 1 + k * 6, 0, 1));
    const lean = -Math.cos(u * Math.PI) * -.5; at(M.play, PLASTIC, [C.coral, C.orange, C.yellow], px(u), py(u), .6, small ? .27 : .38, [.22 + s * .5, -.42 + lean, lean * .6], 5, 0, 1);
    at(M.star, PLASTIC, [C.violet, C.pink, C.coral], small ? -.08 : -.06, small ? -.2 : -.2, -.3, small ? .5 : .74, [.18 + s * .3, -.25 + s, time * .12], 3, 0, 1);
    at(M.cursor, PLASTIC, [C.lime, C.lime, C.green], small ? .2 : .52, small ? -.5 : -.56, .5, small ? .27 : .38, [.2, -.35 + s, 0], 5, 0, 1); },
};
const slots = $$("[data-scene]").map(el => ({ el, name: el.dataset.scene, in: 0 }));
function scenes(time, dt) {
  for (const s of slots) {
    const r = s.el.getBoundingClientRect(), k = Math.min(r.width, r.height) / 2, x = r.left + r.width / 2, y = r.top + r.height / 2, reach = 1.4; if (!k || y < -k * reach || y > vh + k * reach) { if (y > vh + k * reach) s.in = 0; continue; }
    if (y < vh * .93 + k * .2 || still) s.in += dt; if (s.in <= 0) continue;
    const pos = clamp(1 - y / vh * 2, -1.4, 1.4);
    const at = (mesh, mat, cols, ax, ay, az, size, rot, order = 0, sq = 0, fixed = 0) => { const g = order < 0 || still ? 1 : land(part(s.in, order * .09, .7 + order * .09)); draw(mesh, mat, cols, x + ax * k, y - ay * k - (order > 0 && !fixed ? pos * -14 * order : 0), az * k + 200, size * k * g, fixed ? rot : [rot[0] + mouse.y * .16, rot[1] + mouse.x * .22 + (order < 0 ? 0 : (1 - snap(part(s.in, 0, 1.1))) * -2.2), rot[2]], { sq: sq || [1, 1, 1], reach: 2.6, k: k * .22 }); };
    SCENES[s.name](at, still ? 0 : time, pos * .5, r.width / r.height);
  }
}

/* ---------- 6. Drawing ---------- */
const paint = items => { for (const i of items) { const mask = i.mat !== HOLE; gl.colorMask(mask, mask, mask, mask); gl.uniformMatrix3fv(U.uR, false, i.r); gl.uniform4f(U.uO, i.x, i.y, i.z, i.s); gl.uniform3f(U.uS, ...i.sq); gl.uniform3f(U.uA, ...i.cols[0]); gl.uniform3f(U.uB, ...i.cols[1]); gl.uniform3f(U.uC, ...i.cols[2]); gl.uniform1i(U.uM, i.mat); gl.uniform1f(U.uK, i.k); gl.bindVertexArray(i.mesh.vao); gl.drawElements(gl.TRIANGLES, i.mesh.count, gl.UNSIGNED_SHORT, 0); } gl.colorMask(true, true, true, true); };
let last = performance.now(), time = 0, empty = false;
const player = document.querySelector(".theatre");
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; if (player.open) return; time += dt; resize();
  mouse.x = lerp(mouse.x, mouse.tx, 1 - Math.exp(-5 * dt)); mouse.y = lerp(mouse.y, mouse.ty, 1 - Math.exp(-5 * dt));
  list = []; hero(time); scenes(time, dt); if (!list.length && empty) return; empty = !list.length;
  // springs share one mesh, so only one can be drawn in a frame: the hero and its film are never on screen together
  const solid = list.filter(i => i.mat !== GLASS), glass = list.filter(i => i.mat === GLASS).sort((a, b) => a.z - b.z);
  gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(prog); gl.uniform2f(U.uV, vw, vh); gl.uniform1i(U.uScene, 0); gl.clearColor(0, 0, 0, 0);
  if (glass.length) { gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, tw, th); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); paint(solid.filter(i => !i.alone)); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); }
  gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); paint(solid); paint(glass); gl.bindVertexArray(null);
}
requestAnimationFrame(frame);
})();
