// Where every sentence goes. Each petal, leaf and the stem is a flat sheet;
// words are laid out on the sheet here, and wordShaders.js bends the sheet into 3D.
const TOTAL = 22186, PETALS = 34, STEM_LENGTH = 4.7, STEM_RADIUS = 0.062;
const GOLDEN = Math.PI * (3 - Math.sqrt(5)), RAD = Math.PI / 180;

function random(seed) {            // small seeded generator, so the flower is the same every time
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const stemCenter = y => [0.2 * Math.sin(y * 0.62) * smooth(0, 1.6, y), -y, 0.1 * Math.sin(y * 0.9) * smooth(0, 2, y)];

// kind 0 = petal, 1 = leaf, 2 = stem. Angles are measured from straight up.
function makeParts(rnd) {
  const parts = [];
  for (let i = 0; i < PETALS; i++) {
    const t = Math.pow(i / (PETALS - 1), 0.8);            // 0 = heart of the flower, 1 = outermost
    parts.push({ kind: 0, at: [0, 0.02 - 0.05 * t, 0], turn: i * GOLDEN + (rnd() - .5) * .25, layer: t,
      bud: [mix(50, 78, t) * RAD, mix(-22, -46, t) * RAD],
      open: [mix(24, 84, t) * RAD, (mix(22, 112, t) + (rnd() - .5) * 16) * RAD],
      length: mix(0.95, 1.75, t) * mix(.95, 1.06, rnd()), width: mix(0.42, 0.98, t),
      cup: mix(1.9, 0.5, t), delay: 3.7 + (1 - t) * 2.3, ruffle: mix(.035, .085, t), seed: rnd() * 40 });
  }
  for (let i = 0; i < 5; i++)                                // sepals
    parts.push({ kind: 1, at: [0, -.03, 0], turn: i * 1.257 + .3, layer: 0, bud: [75 * RAD, 5 * RAD], open: [95 * RAD, 150 * RAD],
      length: .55, width: .1, cup: 3, delay: 3.6, ruffle: .01, seed: i });
  [[1.25, .5, .85, .27, 38, 96], [2.1, 2.5, .95, .31, 48, 92], [3.1, 4.3, .9, .28, 40, 100]].forEach(([y, turn, length, width, a, b], i) =>
    parts.push({ kind: 1, at: stemCenter(y), turn, layer: 0, bud: [12 * RAD, 20 * RAD], open: [a * RAD, b * RAD],
      length, width, cup: 1.5, delay: 2.2 + i * .5, ruffle: .025, seed: 9 + i }));
  parts.push({ kind: 2, at: [0, 0, 0], turn: 0, layer: 0, bud: [0, 0], open: [0, 0], length: STEM_LENGTH,
    width: Math.PI * STEM_RADIUS, cup: 0, delay: 0, ruffle: 0, seed: 0 });
  return parts;
}

// Half-width of a sheet at height y: this is the silhouette of a petal or leaf.
function outline(p, y) {
  if (p.kind === 2) return p.width;
  const u = y / p.length;
  if (u <= 0 || u >= 1) return 0;
  if (p.kind === 1) return p.width * Math.pow(Math.sin(Math.PI * Math.pow(u, .8)), .85);
  return u < .64 ? p.width * (.13 + .87 * smooth(0, .64, u)) : p.width * Math.pow(1 - Math.pow((u - .64) / .36, 2.3), .5);
}

// Fill one sheet with words that follow its veins, then trace its edge.
function weave(p, id, h, words, rnd, out) {
  const veins = p.kind === 0 ? y => p.width * (.13 + .87 * smooth(0, .64, y / p.length)) : () => p.width;
  const gap = h * 1.02, cols = Math.max(2, Math.round(2 * p.width / gap));
  for (let c = 0; c < cols; c++) {
    const s = (c + .5) / cols * 2 - 1;
    const rank = c % 8 === 0 ? 8 : c % 4 === 0 ? 4 : c % 2 === 0 ? 2 : 1;   // thin out where veins crowd together
    let y = rnd() * h * 3;
    while (y < p.length) {
      const word = rnd() * words.length | 0, w = words[word].aspect * h, mid = y + w / 2;
      const wide = veins(mid), x = s * wide, crowd = p.width / wide;
      const tilt = Math.atan2(s * (veins(mid + .01) - wide), .01);
      y += w + h * .34;
      if (crowd > 1.35 * rank) continue;
      const jag = p.kind === 0 ? 1 + .035 * Math.sin(s * 9 + p.seed) : 1;
      if (Math.abs(x) > outline(p, mid * jag) - h * .5 || y > p.length) continue;
      out.push([x, mid, (p.kind === 1 ? -1 : 1) * Math.PI / 2 - tilt, id, w, h, rnd(), 0, word]);
    }
  }
  if (p.kind === 2) return;
  const edge = h * 1.12, pts = [], n = 160;
  for (let i = 0; i <= 2 * n; i++) {
    const a = i <= n ? i / n : 2 - i / n, y = (1 - Math.pow(1 - a, 2)) * p.length;
    pts.push([(i <= n ? -1 : 1) * outline(p, y), y]);
  }
  let k = 0, carry = 0;
  while (k < pts.length - 1) {
    const word = rnd() * words.length | 0, w = words[word].aspect * edge, from = pts[k];
    let j = k; while (j < pts.length - 1 && Math.hypot(pts[j][0] - from[0], pts[j][1] - from[1]) < w) j++;
    const to = pts[j], d = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (d >= w * .9) out.push([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, Math.atan2(to[1] - from[1], to[0] - from[0]), id, w, edge, rnd(), 1, word]);
    k = Math.max(j, k + 1);
  }
}

// Search for the lettering size that yields exactly TOTAL sentences.
function plant(words) {
  const parts = makeParts(random(7));
  const grow = h => { const out = [], rnd = random(21); parts.forEach((p, i) => weave(p, i, p.kind ? h * 1.12 : h, words, rnd, out)); return out; };
  let lo = .008, hi = .06, best = null;
  for (let i = 0; i < 14; i++) { const h = (lo + hi) / 2, out = grow(h); if (out.length >= TOTAL) { best = out; lo = h; } else hi = h; }
  const rnd = random(5);
  while (best.length > TOTAL) { const i = rnd() * best.length | 0; best[i] = best[best.length - 1]; best.pop(); }
  return { parts, words: best };
}
