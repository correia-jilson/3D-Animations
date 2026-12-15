// Lettering atlas, camera move, timeline and controls.
{
const $ = id => document.getElementById(id);
const LENGTH = 25, MARKS = { bud: 0, stem: 2.4, bloom: 4.2, quote: 22.6 };
const canvas = $('flower'), gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = { t: still ? LENGTH : 0, playing: !still, yaw: 0, pitch: 0, zoom: 1, touched: -9, drift: 0 };
let draw = () => {};

// ---------- WebGL helpers ----------
function program(vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  return new Proxy({ p }, { get: (o, k) => k === 'p' ? p : (o[k] ??= gl.getUniformLocation(p, k)) });
}
function texture(min, mag) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

// ---------- lettering: every phrase drawn once into one big texture ----------
const FONT = `600 76px "Cormorant Garamond","Noto Serif Devanagari","Noto Serif Bengali","Noto Serif Tamil","Noto Serif Telugu","Noto Serif Gujarati","Noto Serif Kannada","Noto Serif Malayalam","Noto Serif Gurmukhi","Noto Sans Oriya","Noto Serif Sinhala","Noto Serif Khmer","Noto Serif Armenian","Noto Serif Georgian","Noto Serif Ethiopic","Noto Serif Thai","Noto Serif Lao","Noto Serif Myanmar","Noto Naskh Arabic","Noto Serif Hebrew",Georgia,"Noto Serif CJK SC","Noto Serif",serif`;
function letterAtlas() {
  const c = document.createElement('canvas'), W = 4096, H = 112; c.width = W;
  const g = c.getContext('2d', { willReadFrequently: true }); g.font = FONT;
  let x = 0, y = 0;
  const words = LANGUAGES.map(l => {
    const w = Math.ceil(g.measureText(l.text).width) + 20;
    if (x + w > W) { x = 0; y += H; }
    const r = { x, y, w, text: l.text }; x += w; return r;
  });
  c.height = Math.min(4096, y + H);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, c.height); g.fillStyle = '#fff'; g.font = FONT; g.textBaseline = 'alphabetic';
  for (const r of words) {
    g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, H); g.clip(); g.fillText(r.text, r.x + 10, r.y + 78); g.restore();
    r.uv = [(r.x + 4) / W, (r.y + 4) / c.height, (r.x + r.w - 4) / W, (r.y + H - 4) / c.height];
    r.aspect = (r.w - 8) / (H - 8) * 1.0;
  }
  return { c, words };
}

// ---------- camera: [time, look-at, yaw, pitch, distance] ----------
const D = Math.PI / 180;
const SHOTS = [
  [0,    [0,.52,0],      60, 2, 4.4],
  [3.6,  [0,.60,0],      78, 4, 3.9],
  [5.4,  [0,.50,0],      96, 16, 3.5],
  [7.2,  [0,.35,0],     116, 36, 3.5],
  [8.5,  [0,.30,0],     132, 44, 1.9],
  [9.5,  [-.06,-.9,.2],  178, 6, 1.1],
  [10.5, [-.17,-1.83,.37], 226, -48, .36],
  [12.3, [-.12,-1.86,.34], 236, -40, .40],
  [13.6, [0,-.9,0],     250, -24, 1.2],
  [15.2, [0,-.15,0],    285, -42, 2.1],
  [16.8, [0,.15,0],     325, 5, 4.6],
  [19.4, [0,.15,0],     368, 27, 4.4],
  [21.6, [0,0,0],       396, 12, 4.7],
  [23.6, [0,-2.2,0],   418, 3, 9.8],
  [25,   [0,-2.25,0],    424, 3, 10],
].map(([t, at, yaw, pitch, d]) => [t, ...at, yaw * D, pitch * D, Math.log(d)]);
function shot(t) {
  let i = 0; while (i < SHOTS.length - 2 && t > SHOTS[i + 1][0]) i++;
  const a = SHOTS[i], b = SHOTS[i + 1], p = SHOTS[i - 1] || a, n = SHOTS[i + 2] || b, h = b[0] - a[0], u = Math.min(1, Math.max(0, (t - a[0]) / h));
  return a.slice(1).map((v, j) => { j++;
    const m = (x, y, z) => { const l = (y[j] - x[j]) / (y[0] - x[0] || 1), r = (z[j] - y[j]) / (z[0] - y[0] || 1); return l * r <= 0 ? 0 : 2 * l * r / (l + r); };
    const m0 = m(p, a, b) * h, m1 = m(a, b, n) * h, u2 = u * u, u3 = u2 * u;
    return (2*u3 - 3*u2 + 1) * v + (u3 - 2*u2 + u) * m0 + (3*u2 - 2*u3) * b[j] + (u3 - u2) * m1; });
}
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
function camera(aspect) {
  const [x, y, z, yaw, pitch, ld] = shot(state.t), base = Math.exp(ld);
  const roomy = smooth(1.2, 3.2, base), fit = mix(1, Math.max(1, (base > 7 ? .62 : .98) / aspect), roomy);
  const d = base * fit * state.zoom, a = yaw + state.yaw + state.drift, e = Math.max(-1.45, Math.min(1.45, pitch + state.pitch));
  const at = [x, y, z], eye = [x + d*Math.cos(e)*Math.cos(a), y + d*Math.sin(e), z + d*Math.cos(e)*Math.sin(a)];
  const f = unit(at.map((v, i) => eye[i] - v)), r = unit(cross([0,1,0], f)), u = cross(f, r), n = .02, F = 60, q = 1 / Math.tan(20 * D);
  return { eye, focus: d,
    view: new Float32Array([r[0],u[0],f[0],0, r[1],u[1],f[1],0, r[2],u[2],f[2],0, -dot(r,eye),-dot(u,eye),-dot(f,eye),1]),
    proj: new Float32Array([q/aspect,0,0,0, 0,q,0,0, 0,0,(F+n)/(n-F),-1, 0,0,2*F*n/(n-F),0]) };
}

// ---------- set the flower up on the GPU ----------
function build() {
  const { c: sheet, words } = letterAtlas(), flower = plant(words), rnd = random(99), N = flower.words.length;
  const data = new Float32Array(N * 16);
  flower.words.forEach((w, i) => {
    const p = flower.parts[w[3]], r = rnd(), late = rnd() < .05 ? rnd() * 2.6 : 0;
    const when = (p.kind ? .5 + .42 * (p.kind === 2 ? w[1] * .75 : 3 + p.at[1] * -1) * mix(.6, 1.1, r) : .35 + 3.1 * Math.pow(r, .85)) + late + (w[7] ? .35 : 0);
    const ang = rnd() * 6.283, far = 1.2 + rnd() * 3.2, high = p.kind ? p.at[1] - (p.kind === 2 ? w[1] : 0) : w[1] * .9;
    data.set([w[0], w[1], w[2], w[3], w[4], w[5], w[6], w[7], ...words[w[8]].uv,
      Math.cos(ang) * far, high + (rnd() - .5) * .9, Math.sin(ang) * far, when], i * 16);
  });

  const word = program(WORD_VERTEX, WORD_FRAGMENT), blur = program(SCREEN_VERTEX, BLUR_FRAGMENT), finish = program(SCREEN_VERTEX, FINISH_FRAGMENT);
  const atlas = texture(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet); gl.generateMipmap(gl.TEXTURE_2D);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  const sheets = texture(gl.NEAREST, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, flower.parts.length, 0, gl.RGBA, gl.FLOAT, new Float32Array(flower.parts.flatMap(p =>
    [...p.at, p.turn, ...p.bud, ...p.open, p.length, p.cup, p.width, p.delay, p.ruffle, p.seed, p.kind, p.layer])));

  const SEG = 5, strip = []; for (let i = 0; i <= SEG; i++) strip.push(i/SEG - .5, -.5, i/SEG - .5, .5);
  const vao = gl.createVertexArray(), empty = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  for (let i = 1; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); }

  let W = 0, H = 0, T = null, scale = Math.min(devicePixelRatio || 1, 2), slow = 0;
  function target(w, h) { const t = texture(gl.LINEAR, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; }
  function resize() {
    const w = Math.max(2, Math.round(canvas.clientWidth * scale)), h = Math.max(2, Math.round(canvas.clientHeight * scale));
    if (w === W && h === H) return;
    W = canvas.width = w; H = canvas.height = h;
    if (T) { gl.deleteFramebuffer(T.ms); T.rb.forEach(r => gl.deleteRenderbuffer(r)); [T.full, T.a, T.b].forEach(x => { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }); }
    const ms = gl.createFramebuffer(), rb = [gl.createRenderbuffer(), gl.createRenderbuffer()], s = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, a], i) => {
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, f, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, rb[i]); });
    const q = [Math.max(1, W >> 2), Math.max(1, H >> 2)];
    T = { ms, rb, full: target(W, H), a: target(...q), b: target(...q) };
  }
  const bind = (unitNo, t) => { gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(gl.TEXTURE_2D, t); };

  draw = (now, dt) => {
    if (dt) { slow = slow * .95 + (dt > 34 ? .05 : 0); if (slow > .6 && scale > 1) { scale = Math.max(1, scale * .75); slow = 0; } }
    resize();
    const cam = camera(W / H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.useProgram(word.p); bind(0, atlas); bind(1, sheets); gl.uniform1i(word.atlas, 0); gl.uniform1i(word.sheets, 1);
    gl.uniformMatrix4fv(word.view, false, cam.view); gl.uniformMatrix4fv(word.proj, false, cam.proj); gl.uniform3fv(word.eye, cam.eye);
    gl.uniform1f(word.time, state.t >= LENGTH ? LENGTH + now : state.t); gl.uniform1f(word.focus, cam.focus); gl.uniform1f(word.sway, still ? 0 : 1);
    gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, strip.length / 2, N);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.full.f);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(empty); gl.useProgram(blur.p); gl.uniform1i(blur.image, 0); gl.viewport(0, 0, T.a.w, T.a.h);
    const pass = (from, to, x, y) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); bind(0, from.t); gl.uniform2f(blur.stride, x / T.a.w, y / T.a.h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    pass(T.full, T.a, 1, 0); pass(T.a, T.b, 0, 1); pass(T.b, T.a, 2.2, 0); pass(T.a, T.b, 0, 2.2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(finish.p);
    bind(0, T.full.t); bind(1, T.b.t); gl.uniform1i(finish.image, 0); gl.uniform1i(finish.glow, 1); gl.uniform1f(finish.power, mix(.38, .34, smooth(2.5, 6, state.t)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

// ---------- scrolling languages, timeline ----------
const list = $('list'), ROW = 34;
for (const l of LANGUAGES) {
  const li = document.createElement('li'), name = document.createElement('span'), text = document.createElement('bdi');
  name.textContent = l.lang; text.textContent = l.text; li.append(name, text); list.append(li);
}
let current = null;
function hud() {
  const at = Math.min(1, state.t / (MARKS.quote - .6)) * (LANGUAGES.length - 1), now = list.children[Math.round(at)];
  list.style.transform = `translateY(${$('said').clientHeight - ROW * (at + 2)}px)`;
  if (now !== current) { current?.classList.remove('now'); now.classList.add('now'); current = now; }
  $('seek').value = state.t; $('seek').style.setProperty('--p', state.t / LENGTH * 100 + '%');
  $('clock').textContent = '00:' + String(Math.floor(state.t)).padStart(2, '0');
  for (const b of document.querySelectorAll('[data-mark]')) b.classList.toggle('on', state.t >= MARKS[b.dataset.mark]);
  $('quote').classList.toggle('on', state.t >= MARKS.quote); $('said').classList.toggle('off', state.t >= MARKS.quote);
  $('play').textContent = state.t >= LENGTH ? 'Replay' : state.playing ? 'Pause' : 'Play';
}
function seek(t) { state.t = Math.max(0, Math.min(LENGTH, t)); state.drift = 0; }

// ---------- controls ----------
const toggle = () => { if (state.t >= LENGTH) { seek(0); state.yaw = state.pitch = 0; state.zoom = 1; state.playing = true; } else state.playing = !state.playing; };
$('play').onclick = toggle;
$('seek').oninput = e => { seek(+e.target.value); state.playing = false; };
for (const b of document.querySelectorAll('[data-mark]')) b.onclick = () => { seek(MARKS[b.dataset.mark]); state.playing = true; };
const fingers = new Map(); let pinch = 0;
canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
canvas.onpointermove = e => {
  const last = fingers.get(e.pointerId); if (!last) return;
  const n = fingers.size; state.touched = performance.now() / 1000;
  if (n === 1) { state.yaw += (e.clientX - last[0]) * .006; state.pitch = Math.max(-1.5, Math.min(1.5, state.pitch + (e.clientY - last[1]) * .005)); }
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (n === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; }
};
canvas.onpointerup = canvas.onpointercancel = e => { fingers.delete(e.pointerId); pinch = 0; };
const zoom = k => { state.zoom = Math.max(.12, Math.min(2.2, state.zoom * k)); state.touched = performance.now() / 1000; };
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
addEventListener('keydown', e => {
  if (e.target.closest('button,input')) return;
  if (e.key === ' ') { e.preventDefault(); toggle(); }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') seek(state.t + (e.key === 'ArrowRight' ? 1 : -1));
});

// ---------- go ----------
let last = 0;
function frame(ms) {
  const now = ms / 1000, dt = Math.min(.1, now - last); const raw = (now - last) * 1000; last = now;
  if (state.playing && state.t < LENGTH) state.t = Math.min(LENGTH, state.t + dt);
  const resting = fingers.size === 0 && now - state.touched > 1.6;
  if (state.playing && state.t < LENGTH && resting) { const k = Math.exp(-dt * 1.6); state.yaw *= k; state.pitch *= k; state.zoom = Math.pow(state.zoom, k); }
  if (state.t >= LENGTH && resting && !still) state.drift += dt * .12;
  draw(still ? 0 : now % 6283, raw); hud(); requestAnimationFrame(frame);
}
async function start() {
  if (!gl) throw Error('This flower needs WebGL 2, which this browser has turned off.');
  const all = LANGUAGES.map(l => l.text).join(' ');
  await Promise.race([document.fonts.load(FONT, all), new Promise(r => setTimeout(r, 5000))]).catch(() => {});
  build(); $('wait').remove();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
  window.flower = { seek: t => { seek(t); state.playing = false; }, state };
  requestAnimationFrame(ms => { last = ms / 1000; frame(ms); });
}
start().catch(e => { $('wait').textContent = e.message; });
}
