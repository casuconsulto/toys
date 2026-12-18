'use strict';
/* emojji mural — one emoji in, that emoji blown up and made of itself out.
   render big on a hidden canvas, sample a grid (coverage + brightness per
   cell), stamp the emoji wherever the shape covers a cell. detail mode:
   cells far from the dominant tone are features — feature tiles in the
   copy-paste text, shrunken tiles in the png. */

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const BLANK = '⠀'; // braille blank U+2800: invisible, emoji-width,
// and chat clients (Discord especially) don't collapse or trim it —
// a blank tile still occupies its cell when pasted

function firstGrapheme(str) {
  const s = String(str || '').trim();
  if (!s) return '';
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    for (const part of seg.segment(s)) return part.segment;
  }
  return [...s][0] || '';
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/* cells: [{coverage: 0..1, lum: 0..1}] row-major, n x n.
   returns per-cell kind: 'bg' | 'tile' | 'feature', plus dominant tone. */
function classifyCells(cells, opts) {
  const edge = opts.edge;                 // coverage needed to count as inside
  const detail = opts.mode === 'detail';
  const delta = 0.45 * opts.strength;     // tone distance that makes a feature
  const inside = cells.filter(c => c.coverage >= Math.max(edge, 0.5));
  const tone = median((inside.length ? inside : cells.filter(c => c.coverage >= edge))
    .map(c => c.lum));
  const kinds = cells.map(c => {
    if (c.coverage < edge) return 'bg';
    if (detail && Math.abs(c.lum - tone) > delta) return 'feature';
    return 'tile';
  });
  return { kinds, tone };
}

/* detail shrink for the png: deviation from dominant tone, scaled by
   strength, capped so features stay visible as tiny copies. */
function tileScale(cell, tone, opts) {
  if (opts.mode !== 'detail') return 1;
  const dev = Math.abs(cell.lum - tone);
  const shrink = Math.min(0.62, dev * (0.25 + 1.1 * opts.strength));
  return 1 - shrink;
}

function muralText(kinds, n, tiles, glyphs) {
  const rows = [];
  for (let y = 0; y < n; y++) {
    let row = '';
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      row += (glyphs && kinds[i] === 'tile') ? glyphs[i] : tiles[kinds[i]];
    }
    rows.push(row);
  }
  return rows.join('\n');
}

/* mosaic matching: pick the palette emoji whose average color is
   nearest the cell's, with a coverage penalty so sparse glyphs don't
   fill solid cells. variety > 0 samples among color-nearby emoji
   instead of always taking the single nearest — seeded, so a given
   mural is stable across re-renders instead of flickering. */
function colorDistance(cell, p) {
  const rm = (cell.r + p.r) / 2;
  const dr = cell.r - p.r, dg = cell.g - p.g, db = cell.b - p.b;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg +
                   (2 + (255 - rm) / 256) * db * db)
       + Math.abs((cell.coverage ?? 1) - p.cov) * 60;
}
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function matchPalette(cell, palette, variety, seed) {
  let best = null, bestD = Infinity;
  for (const p of palette) {
    const d = colorDistance(cell, p);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (!best) return null;
  if (variety <= 0) return best.e;
  const near = [];
  for (const p of palette) {
    const d = colorDistance(cell, p);
    if (d <= bestD + variety * 110) near.push([d, p]);
  }
  if (near.length < 2) return best.e;
  const rand = seededRandom(seed);
  let total = 0;
  const weights = near.map(([d]) => {
    const w = Math.exp(-(d - bestD) / (8 + variety * 70));
    total += w;
    return w;
  });
  let roll = rand() * total;
  for (let i = 0; i < near.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return near[i][1].e;
  }
  return near[near.length - 1][1].e;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { firstGrapheme, median, classifyCells, tileScale, muralText, BLANK,
                     colorDistance, matchPalette, seededRandom };
}

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const state = {
    emoji: '🍕', mode: 'detail', n: 18, edge: 0.30, strength: 0.60,
    bgTile: '⬛️', featureTile: '⬛️', pngBg: 'dark', depth: 1,
    variety: 0.35, paletteSource: 'all', textView: 'mimic', zoomIntro: false,
  };
  let emojiGroups = null;      // picker + family data, lazy-loaded
  let emojiDataPromise = null;
  let palette = null;          // mosaic palette, built on first use
  let palettePromise = null;

  // shareable state: ?e=🍕&n=18&mode=mosaic&d=2
  const params = new URLSearchParams(location.search);
  if (params.get('e')) state.emoji = firstGrapheme(params.get('e')) || state.emoji;
  if (['detail', 'silhouette', 'mosaic'].includes(params.get('mode'))) {
    state.mode = params.get('mode');
  }
  if (['all', 'family', 'close', 'similar'].includes(params.get('pal'))) {
    state.paletteSource = params.get('pal');
  }
  const pn = parseInt(params.get('n'), 10);
  if (pn >= 8 && pn <= 32) state.n = pn;
  const pd = parseInt(params.get('d'), 10);
  if (pd >= 1 && pd <= 4) state.depth = pd;

  const sample = document.createElement('canvas');
  sample.width = sample.height =
    matchMedia('(pointer: coarse)').matches ? 256 : 512;
  const sctx = sample.getContext('2d', { willReadFrequently: true });

  // draw an emoji fitted to its bounding box, centered in an S x S box
  function drawEmojiFitted(ctx, emoji, S) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let size = 400;
    ctx.font = `${size}px ${EMOJI_FONT}`;
    const m = ctx.measureText(emoji);
    const w = (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0);
    const h = (m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0);
    if (w > 0 && h > 0) {
      const scale = (S * 0.94) / Math.max(w, h);
      size = Math.round(size * scale);
      ctx.font = `${size}px ${EMOJI_FONT}`;
      const x = (S - w * scale) / 2 + (m.actualBoundingBoxLeft || 0) * scale;
      const y = (S - h * scale) / 2 + (m.actualBoundingBoxAscent || 0) * scale;
      ctx.fillText(emoji, x, y);
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.round(S * 0.82)}px ${EMOJI_FONT}`;
      ctx.fillText(emoji, S / 2, S / 2);
    }
  }

  function sampleCells(emoji, n) {
    const S = sample.width;
    sctx.clearRect(0, 0, S, S);
    drawEmojiFitted(sctx, emoji, S);
    const data = sctx.getImageData(0, 0, S, S).data;
    const cellPx = S / n;
    const cells = [];
    for (let cy = 0; cy < n; cy++) {
      for (let cx = 0; cx < n; cx++) {
        let alphaSum = 0, lumSum = 0, count = 0;
        let rSum = 0, gSum = 0, bSum = 0;
        const x0 = Math.floor(cx * cellPx), x1 = Math.floor((cx + 1) * cellPx);
        const y0 = Math.floor(cy * cellPx), y1 = Math.floor((cy + 1) * cellPx);
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const i = (y * S + x) * 4;
            const a = data[i + 3] / 255;
            alphaSum += a;
            rSum += a * data[i]; gSum += a * data[i + 1]; bSum += a * data[i + 2];
            lumSum += a * (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
            count++;
          }
        }
        cells.push({
          coverage: count ? alphaSum / count : 0,
          lum: alphaSum > 0 ? lumSum / alphaSum : 0,
          r: alphaSum > 0 ? rSum / alphaSum : 0,
          g: alphaSum > 0 ? gSum / alphaSum : 0,
          b: alphaSum > 0 ? bSum / alphaSum : 0,
        });
      }
    }
    return cells;
  }

  let currentText = '';
  // render caches: sampling 512x512 and mosaic matching thousands of
  // palette entries per slider tick is what made the mouse drag.
  // sample only when emoji/resolution change, match only when the
  // mosaic inputs change, and coalesce bursts into one frame.
  let sampleCache = { key: '', cells: null };
  let glyphCache = { key: '', glyphs: null, note: '' };
  let spriteCache = { key: '', sprite: null };
  let renderQueued = false;
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => { renderQueued = false; render(); });
  }

  function loadEmojiData() {
    if (emojiGroups) return Promise.resolve(emojiGroups);
    if (!emojiDataPromise) {
      emojiDataPromise = new Promise((resolve, reject) => {
        const el = document.createElement('script');
        el.src = '/assets/emoji-data.js';
        el.onload = () => { emojiGroups = window.EMOJI_GROUPS || []; resolve(emojiGroups); };
        el.onerror = reject;
        document.head.appendChild(el);
      });
    }
    return emojiDataPromise;
  }
  // group entries flattened across subgroups: [[emoji, name, subgroup], ...]
  function groupEntries(group) {
    const out = [];
    for (const [sub, list] of group[1]) {
      for (const [e, name] of list) out.push([e, name, sub]);
    }
    return out;
  }
  function targetFamily(emoji = state.emoji) {
    if (!emojiGroups) return null;
    for (const group of emojiGroups) {
      for (const [e, , sub] of groupEntries(group)) {
        if (e === emoji) return { group: group[0], sub };
      }
    }
    return null;
  }

  /* mosaic palette: every emoji rendered once on this device, average
     color + coverage measured, near-duplicates thinned per family.
     cached in localStorage; the font is the visitor's own, so the
     palette matches what they actually see. */
  function buildPalette() {
    if (palette) return Promise.resolve(palette);
    if (palettePromise) return palettePromise;
    palettePromise = (async () => {
      try {
        const cached = JSON.parse(localStorage.getItem('emojji-palette-v3') || 'null');
        if (Array.isArray(cached) && cached.length > 100) {
          palette = cached.map(([e, r, g, b, cov, group, sub, sig]) =>
            ({ e, r, g, b, cov, group, sub, sig }));
          return palette;
        }
      } catch { /* cache is a convenience, rebuild below */ }
      const groups = await loadEmojiData();
      const candidates = [];
      for (const group of groups) {
        if (group[0] === 'Flags') continue;
        for (const [e, , sub] of groupEntries(group)) {
          candidates.push({ e, group: group[0], sub });
        }
      }
      const c = document.createElement('canvas');
      c.width = c.height = 48;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      const buckets = new Map();
      for (let start = 0; start < candidates.length; start += 100) {
        for (const cand of candidates.slice(start, start + 100)) {
          ctx.clearRect(0, 0, 48, 48);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `40px ${EMOJI_FONT}`;
          ctx.fillText(cand.e, 24, 26);
          const data = ctx.getImageData(0, 0, 48, 48).data;
          let aSum = 0, r = 0, g = 0, b = 0, covered = 0;
          const sig = new Array(16).fill(0);
          for (let px = 0; px < 48 * 48; px++) {
            const i = px * 4;
            const a = data[i + 3] / 255;
            if (a > 0.15) covered++;
            aSum += a; r += a * data[i]; g += a * data[i + 1]; b += a * data[i + 2];
            sig[((px / 48 | 0) / 12 | 0) * 4 + ((px % 48) / 12 | 0)] += a / 144;
          }
          const cov = covered / (48 * 48);
          if (cov < 0.22 || aSum === 0) continue;
          const entry = { ...cand, r: r / aSum, g: g / aSum, b: b / aSum, cov,
                          sig: sig.map(v => Math.round(v * 255)) };
          const key = `${cand.group}|${entry.r >> 4},${entry.g >> 4},${entry.b >> 4}`;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(entry);
        }
        await new Promise(r => setTimeout(r, 0)); // keep the page alive
      }
      palette = [];
      for (const list of buckets.values()) {
        list.sort((a, b) => b.cov - a.cov);
        palette.push(...list.slice(0, 3));
      }
      try {
        localStorage.setItem('emojji-palette-v3', JSON.stringify(
          palette.map(p => [p.e, Math.round(p.r), Math.round(p.g), Math.round(p.b),
                            Math.round(p.cov * 100) / 100, p.group, p.sub, p.sig])));
      } catch { /* private mode etc. — palette still works this session */ }
      return palette;
    })();
    return palettePromise;
  }
  /* similarity, formalized: two emoji are similar insofar as their
     measured fingerprints agree — 4x4 alpha shape signature (where
     the ink is), coverage (how much ink), average color. taxonomy
     (family/close family) is unicode's opinion; this is the
     device's measurement. score 0..1, 1 = identical fingerprint. */
  function emojiSimilarity(a, b) {
    let sigDist = 0;
    for (let i = 0; i < 16; i++) sigDist += Math.abs((a.sig?.[i] ?? 0) - (b.sig?.[i] ?? 0)) / 255;
    sigDist /= 16;
    const colorDist = Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) / 441;
    return Math.max(0, 1 - (0.55 * sigDist + 0.2 * Math.abs(a.cov - b.cov) +
                             0.25 * colorDist));
  }
  function paletteSubsetFor(targetEmoji) {
    if (state.paletteSource === 'all') return { list: palette, note: 'all emoji' };
    if (state.paletteSource === 'similar') {
      const target = palette.find(p => p.e === targetEmoji);
      if (!target) return { list: palette, note: 'all emoji (target not in palette)' };
      const list = [...palette]
        .map(p => [emojiSimilarity(target, p), p])
        .sort((a, b) => b[0] - a[0])
        .slice(0, 72)
        .map(([, p]) => p);
      return { list, note: `72 most similar to ${targetEmoji} (shape+color)` };
    }
    const fam = targetFamily(targetEmoji);
    if (!fam) return { list: palette, note: 'all emoji (target not in picker data)' };
    let list = palette.filter(p => p.group === fam.group);
    let note = `${fam.group.toLowerCase()} family`;
    if (state.paletteSource === 'close') {
      const close = list.filter(p => p.sub === fam.sub);
      if (close.length >= 8) { list = close; note = `${fam.sub} close family`; }
      else note += ' (close family too small)';
    }
    return { list: list.length >= 8 ? list : palette, note };
  }

  function cellAlpha(cell, tone) {
    return state.mode === 'detail'
      ? Math.max(0.5, 1 - Math.abs(cell.lum - tone) * state.strength * 0.6)
      : 1;
  }
  // a mural as a sprite: level 1 is the grid of glyphs, level k is a
  // grid of level k-1 sprites — the fractal, built bottom-up once.
  function muralSprite(level, glyphs, kinds, cells, tone, S = 1024, innerScale = 2) {
    const n = state.n, cell = S / n;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d');
    // inner sprite only needs ~2x its drawn cell size; recursing at
    // full S made depth-3 sprites (and mosaic+zoom) freeze the page
    const inner = level > 1
      ? muralSprite(level - 1, glyphs, kinds, cells, tone,
                    Math.max(128, Math.ceil(cell) * innerScale), innerScale) : null;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        if (kinds[i] === 'bg') continue;
        const scale = tileScale(cells[i], tone, state);
        ctx.globalAlpha = cellAlpha(cells[i], tone);
        if (inner) {
          const size = cell * 1.06 * scale;
          ctx.drawImage(inner, (x + 0.5) * cell - size / 2,
                        (y + 0.5) * cell - size / 2, size, size);
        } else {
          ctx.font = `${Math.round(cell * 1.16 * scale)}px ${EMOJI_FONT}`;
          ctx.fillText(glyphs[i], (x + 0.5) * cell, (y + 0.54) * cell);
        }
      }
    }
    return c;
  }

  function render() {
    const { emoji, n } = state;
    const sampleKey = `${emoji}|${n}`;
    if (sampleCache.key !== sampleKey) {
      sampleCache = { key: sampleKey, cells: sampleCells(emoji, n) };
    }
    const cells = sampleCache.cells;
    const { kinds, tone } = classifyCells(cells, state);

    // per-cell glyphs: the target emoji, or mosaic picks by color
    let glyphs = kinds.map(() => emoji);
    let mosaicNote = '';
    if (state.mode === 'mosaic') {
      if (palette) {
        const glyphKey = [emoji, n, state.variety, state.paletteSource].join('|');
        if (glyphCache.key !== glyphKey) {
          const { list, note } = paletteSubsetFor(emoji);
          const seedBase = [...emoji].reduce((a, ch) => a * 31 + ch.codePointAt(0), 7);
          const matched = matchCellsFast(cells, list, state.variety, seedBase, emoji);
          glyphCache = { key: glyphKey, glyphs: matched,
            note: `mosaic of ${new Set(matched.filter((_, i) => kinds[i] !== 'bg')).size} emoji · palette ${list.length} (${note})` };
        }
        glyphs = glyphCache.glyphs;
        mosaicNote = glyphCache.note;
      } else {
        mosaicNote = 'building emoji palette…';
        $('hold-on').hidden = false;
        buildPalette().then(() => {
                        $('hold-on').hidden = true;
                        if (state.mode === 'mosaic') render();
                      })
                      .catch(() => { $('hold-on').hidden = true;
                                     mosaicNote = 'palette failed to build'; });
      }
    }

    // text mural (the primary output) — copy text is always plain tiles
    currentText = muralText(kinds, n, {
      bg: state.bgTile, feature: state.featureTile, tile: emoji,
    }, state.mode === 'mosaic' ? glyphs : null);
    const pre = $('mural');
    // preview as fixed cells: a blank spacer's glyph width varies by
    // font, so bare text drifts; spans hold every tile to one column.
    // mimic view additionally scales/fades each element exactly like
    // the png does (css transform + opacity), so the text panel reads
    // as the image panel; copy view shows the literal copied tiles.
    const tileFor = { bg: state.bgTile, feature: state.featureTile, tile: emoji };
    const frag = document.createDocumentFragment();
    kinds.forEach((kind, i) => {
      const span = document.createElement('span');
      span.className = 'tile';
      if (state.textView === 'mimic' && kind !== 'bg') {
        span.textContent = glyphs[i];
        const scale = tileScale(cells[i], tone, state);
        if (scale !== 1) span.style.transform = `scale(${scale.toFixed(3)})`;
        const alpha = cellAlpha(cells[i], tone);
        if (alpha !== 1) span.style.opacity = alpha.toFixed(3);
      } else {
        span.textContent = (state.mode === 'mosaic' && kind === 'tile')
          ? glyphs[i] : tileFor[kind];
      }
      frag.appendChild(span);
      if ((i + 1) % n === 0 && i + 1 < kinds.length) {
        frag.appendChild(document.createTextNode('\n'));
      }
    });
    pre.textContent = '';
    pre.appendChild(frag);
    // fit the whole mural in the panel: no scroll box, no cut-off rows
    const fit = Math.min(30, ((pre.clientWidth || 460) - 4) / (n * 1.18));
    pre.style.fontSize = `${fit}px`;
    const chars = [...currentText].length;
    const tiles = kinds.filter(k => k === 'tile').length;
    const features = kinds.filter(k => k === 'feature').length;
    $('text-meta').innerHTML =
      (state.mode === 'mosaic'
        ? `${n}×${n} · ${mosaicNote}`
        : `${n}×${n} · ${tiles}× ${emoji}` +
          (features ? ` · ${features} feature tiles` : '')) +
      ` · ${chars} chars` +
      (chars > 2000 ? ' <span class="warn">— over the 2000-char Discord limit, drop the resolution</span>' : '');

    // png: same grid; depth > 1 stamps mural sprites instead of glyphs.
    // tile resolution doubles per depth level (capped) so the fractal
    // survives actually zooming into the downloaded png.
    const maxCanvas = matchMedia('(pointer: coarse)').matches ? 2048 : 6144;
    let tile = Math.min(64 * 2 ** (state.depth - 1), Math.floor(maxCanvas / n));
    if (zoom.on) tile = Math.min(tile, Math.ceil((matchMedia('(pointer: coarse)').matches ? 900 : 1280) / n));
    const canvas = $('png');
    if (canvas.width !== n * tile) canvas.width = canvas.height = n * tile;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (state.pngBg !== 'transparent') {
      ctx.fillStyle = state.pngBg === 'dark' ? '#0a0a0c' : '#f4f1ea';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    let inner = null;
    if (state.depth > 1 && !zoom.on) {
      const spriteKey = [emoji, n, state.mode, state.edge, state.strength,
                         state.variety, state.paletteSource, state.depth].join('|');
      if (spriteCache.key !== spriteKey) {
        spriteCache = { key: spriteKey,
          sprite: muralSprite(state.depth - 1, glyphs, kinds, cells, tone,
                              tile * 2) };
      }
      inner = spriteCache.sprite;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < n && !zoom.on; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        if (kinds[i] === 'bg') continue;
        const scale = tileScale(cells[i], tone, state);
        ctx.globalAlpha = cellAlpha(cells[i], tone);
        if (inner) {
          const size = tile * 1.06 * scale;
          ctx.drawImage(inner, (x + 0.5) * tile - size / 2,
                        (y + 0.5) * tile - size / 2, size, size);
        } else {
          const size = tile * 1.16 * scale;
          ctx.drawImage(glyphBitmap(glyphs[i]),
                        (x + 0.5) * tile - size / 2,
                        (y + 0.5) * tile - size / 2, size, size);
        }
      }
    }
    ctx.globalAlpha = 1;
    $('png-meta').textContent =
      `${canvas.width}×${canvas.height}px · ${state.mode} · ${state.pngBg} background` +
      (state.depth > 1 && !zoom.on
        ? ` · fractal depth ${state.depth} (lower resolution reads clearer)`
        : '');

    if (zoom.on) {
      clearTimeout(zoom.refreshTimer);
      zoom.refreshTimer = setTimeout(refreshZoom, 200);
    }
    const q = new URLSearchParams({ e: emoji, n: String(n), mode: state.mode });
    if (state.depth > 1) q.set('d', String(state.depth));
    if (zoom.on) q.set('zoom', '1');
    if (state.zoomIntro) q.set('intro', '1');
    if (state.mode === 'mosaic' && state.paletteSource !== 'all') {
      q.set('pal', state.paletteSource);
    }
    history.replaceState(null, '', `${location.pathname}?${q}`);
  }

  // typed-array mosaic matcher: same math as matchPalette, but the
  // object-per-entry version froze at high resolution + variety
  const paletteArrays = new WeakMap();
  function matchCellsFast(cells, list, variety, seedBase, fallback) {
    let arr = paletteArrays.get(list);
    if (!arr) {
      const m = list.length;
      arr = { pr: new Float32Array(m), pg: new Float32Array(m),
              pb: new Float32Array(m), pc: new Float32Array(m) };
      for (let j = 0; j < m; j++) {
        arr.pr[j] = list[j].r; arr.pg[j] = list[j].g;
        arr.pb[j] = list[j].b; arr.pc[j] = list[j].cov;
      }
      paletteArrays.set(list, arr);
    }
    const { pr, pg, pb, pc } = arr;
    const m = list.length;
    // squared redmean + squared coverage penalty: monotonic enough
    // for ranking, and no sqrt in the hot loop
    const dist2 = (cell, j) => {
      const rm = (cell.r + pr[j]) / 2;
      const dr = cell.r - pr[j], dg = cell.g - pg[j], db = cell.b - pb[j];
      const cov = Math.abs(cell.coverage - pc[j]) * 60;
      return (2 + rm / 256) * dr * dr + 4 * dg * dg +
             (2 + (255 - rm) / 256) * db * db + cov * cov;
    };
    return cells.map((cell, i) => {
      let best = -1, bestD2 = Infinity;
      for (let j = 0; j < m; j++) {
        const d2 = dist2(cell, j);
        if (d2 < bestD2) { bestD2 = d2; best = j; }
      }
      if (best < 0) return fallback;
      if (variety <= 0) return list[best].e;
      const bestD = Math.sqrt(bestD2);
      const limit = (bestD + variety * 110) ** 2;
      const temp = 8 + variety * 70;
      let total = 0;
      const near = [];
      for (let j = 0; j < m; j++) {
        const d2 = dist2(cell, j);
        if (d2 <= limit) {
          const w = Math.exp(-(Math.sqrt(d2) - bestD) / temp);
          near.push([j, w]); total += w;
        }
      }
      let pick = seededRandom(seedBase + i * 2654435761)() * total;
      for (const [j, w] of near) { pick -= w; if (pick <= 0) return list[j].e; }
      return list[best].e;
    });
  }

  /* endless zoom: droste into a focal tile, rendered procedurally
     every frame at native resolution (culled recursion, glyph
     bitmap stamps) — no scaled-up sprite, so no blur-then-pop at
     the wrap. depth-independent: recursion is computed from cell
     size alone, pieces replaced in place as they grow; the fractal
     depth setting governs only the still png. */
  const zoom = { on: false, raf: 0, start: 0, fx: 0.5, fy: 0.5,
                 glyphs: null, kinds: null, cells: null, tone: 0,
                 refreshTimer: 0 };
  const glyphBitmaps = new Map();
  function glyphBitmap(emoji) {
    let c = glyphBitmaps.get(emoji);
    if (c) return c;
    if (glyphBitmaps.size > 160) glyphBitmaps.delete(glyphBitmaps.keys().next().value);
    c = document.createElement('canvas');
    const BS = matchMedia('(pointer: coarse)').matches ? 128 : 256;
    c.width = c.height = BS;
    const ctx = c.getContext('2d');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${BS * 0.875}px ${EMOJI_FONT}`;
    ctx.fillText(emoji, BS / 2, BS * 0.5375);
    glyphBitmaps.set(emoji, c);
    return c;
  }
  function zoomSprite() {
    if (!zoom.sprite) {
      zoom.sprite = muralSprite(2, zoom.glyphs, zoom.kinds, zoom.cells,
                                zoom.tone, 256, 2);
    }
    return zoom.sprite;
  }
  const muralDataCache = new Map();
  function muralDataFor(emoji) {
    const key = [emoji, state.n, state.mode, state.edge, state.strength,
                 state.variety, state.paletteSource].join('|');
    let data = muralDataCache.get(key);
    if (data) return data;
    if (zoom.buildBudget !== undefined && zoom.buildBudget <= 0) return null;
    if (zoom.buildBudget !== undefined) zoom.buildBudget--;
    const cells = sampleCells(emoji, state.n);
    const { kinds, tone } = classifyCells(cells, state);
    let glyphs = kinds.map(() => emoji);
    if (state.mode === 'mosaic' && palette) {
      const { list } = paletteSubsetFor(emoji);
      const seedBase = [...emoji].reduce((a, ch) => a * 31 + ch.codePointAt(0), 7);
      glyphs = matchCellsFast(cells, list, state.variety, seedBase, emoji);
    }
    data = { glyphs, kinds, cells, tone };
    if (muralDataCache.size > 64) muralDataCache.delete(muralDataCache.keys().next().value);
    muralDataCache.set(key, data);
    return data;
  }
  function dataSprite(data) {
    if (data.sprite) return data.sprite;
    const S = 256, n = state.n, cell = S / n;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d');
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        if (data.kinds[i] === 'bg') continue;
        const scale = tileScale(data.cells[i], data.tone, state);
        ctx.globalAlpha = cellAlpha(data.cells[i], data.tone);
        const box = cell * 1.16 * scale;
        ctx.drawImage(glyphBitmap(data.glyphs[i]),
                      (x + 0.5) * cell - box / 2,
                      (y + 0.5) * cell - box / 2, box, box);
      }
    }
    data.sprite = c;
    return c;
  }
  function drawZoomMural(ctx, ox, oy, size, W, alphaMul = 1, data = zoom) {
    const n = state.n, cell = size / n;
    // small sub-murals stamp as one sprite instead of n*n glyph draws
    if (size <= 420 && data !== zoom) {
      ctx.globalAlpha = alphaMul;
      ctx.drawImage(dataSprite(data), ox, oy, size, size);
      ctx.globalAlpha = 1;
      return;
    }
    const x0 = Math.max(0, Math.floor((0 - ox) / cell));
    const x1 = Math.min(n - 1, Math.floor((W - ox) / cell));
    const y0 = Math.max(0, Math.floor((0 - oy) / cell));
    const y1 = Math.min(n - 1, Math.floor((W - oy) / cell));
    // center-out order: the tiles being zoomed into claim the
    // per-frame build budget first
    const order = [];
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) order.push([x, y]);
    order.sort((a, b) =>
      ((ox + (a[0] + 0.5) * cell - W / 2) ** 2 + (oy + (a[1] + 0.5) * cell - W / 2) ** 2) -
      ((ox + (b[0] + 0.5) * cell - W / 2) ** 2 + (oy + (b[1] + 0.5) * cell - W / 2) ** 2));
    for (const [x, y] of order) {
      {
        const i = y * n + x;
        if (data.kinds[i] === 'bg') continue;
        const scale = tileScale(data.cells[i], data.tone, state);
        const cx = ox + (x + 0.5) * cell, cy = oy + (y + 0.5) * cell;
        const alpha = cellAlpha(data.cells[i], data.tone) * alphaMul;
        // progressive break-apart: as a tile grows past the floor it
        // crossfades from a plain glyph into its sub-mural over two
        // octaves of cell size, instead of popping into pieces
        const floor = Math.max(28, W / 36) * (zoom.floorScale || 1);
        const u = Math.min(1, Math.max(0, Math.log2(cell / (floor / 2)) / 1.25));
        const f = u * u * (3 - 2 * u);
        if (f < 1) {
          // leaf stamp is a plain glyph: the base view reads as
          // depth 2 (tiles are murals, recognizable), and deeper
          // structure only resolves as you dive into it
          ctx.globalAlpha = alpha * (1 - f);
          const box = cell * 1.16 * scale;
          ctx.drawImage(glyphBitmap(data.glyphs[i]),
                        cx - box / 2, cy - box / 2, box, box);
        }
        if (f > 0) {
          const box = cell * scale;
          const sub = state.mode === 'mosaic'
            ? (muralDataFor(data.glyphs[i]) || data) : data;
          drawZoomMural(ctx, cx - box / 2, cy - box / 2, box, W, alpha * f, sub);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  function zoomFrame(now) {
    if (!zoom.on || !zoom.kinds) return;
    const canvas = $('png');
    const ctx = canvas.getContext('2d');
    const W = canvas.width, n = state.n;
    const period = 7000; // ms per recursion level
    const introMs = zoom.introArmed ? 3500 : 0;
    const elapsed = now - zoom.start;
    if (introMs > 0 && elapsed >= 0 && elapsed < introMs) {
      const u = Math.max(0, elapsed / introMs);
      const f = u * u * (3 - 2 * u);
      ctx.globalAlpha = 1;
      if (state.pngBg !== 'transparent') {
        ctx.fillStyle = state.pngBg === 'dark' ? '#0a0a0c' : '#f4f1ea';
        ctx.fillRect(0, 0, W, W);
      } else {
        ctx.clearRect(0, 0, W, W);
      }
      // the single emoji, dissolving as the mural breaks out of it
      ctx.globalAlpha = 1 - f;
      const gbox = W * (1.16 - 0.16 * f);
      ctx.drawImage(glyphBitmap(state.emoji),
                    W / 2 - gbox / 2, W / 2 - gbox / 2, gbox, gbox);
      const msize = W * (0.82 + 0.18 * f);
      drawZoomMural(ctx, W / 2 - msize / 2, W / 2 - msize / 2, msize, W, f);
      ctx.globalAlpha = 1;
      zoom.raf = requestAnimationFrame(zoomFrame);
      return;
    }
    // dive 3 layers before wrapping: the wrap lands on the same
    // mural, not back at layer one, and recursion is unbounded so
    // tiles never bottom out into single-emoji pixels
    if (zoom.introArmed) { zoom.introArmed = false; zoom.introPlayed = true; }
    const layers = 3;
    const t = (((elapsed - introMs) % (period * layers)) + period * layers) %
              (period * layers) / (period * layers);
    const progress = t * layers;
    const scale = n ** progress;
    ctx.globalAlpha = 1;
    if (state.pngBg !== 'transparent') {
      ctx.fillStyle = state.pngBg === 'dark' ? '#0a0a0c' : '#f4f1ea';
      ctx.fillRect(0, 0, W, W);
    } else {
      ctx.clearRect(0, 0, W, W);
    }
    const size = W * scale;
    // origin eases from the still image's exact alignment (scale 1)
    // to focal-tile-centered (scale n, the wrap point), so starting
    // the zoom doesn't jump the mural off-center
    const dt = Math.min(0.05, Math.max(0, (now - (zoom.lastFrame || now)) / 1000));
    zoom.lastFrame = now;
    // proportional approach: constant fraction per second, so the
    // guidance feels the same at any zoom depth instead of snapping
    const k = 1 - Math.exp(-dt * 0.8);
    zoom.fx += ((zoom.tx ?? zoom.fx) - zoom.fx) * k;
    zoom.fy += ((zoom.ty ?? zoom.fy) - zoom.fy) * k;
    const fx = zoom.fx, fy = zoom.fy;
    const ox = (fx * W + (W / 2 - fx * W) * t) - fx * size;
    const oy = (fy * W + (W / 2 - fy * W) * t) - fy * size;
    zoom.view = { ox, oy, size, W };
    zoom.buildBudget = 2;
    const frameStart = performance.now();
    drawZoomMural(ctx, ox, oy, size, W);
    // adaptive detail: if frames run long, raise the recursion floor
    // (fewer, bigger pieces) instead of freezing; relax when fast
    const frameMs = performance.now() - frameStart;
    zoom.floorScale = Math.min(2.5, Math.max(1,
      (zoom.floorScale || 1) * (frameMs > 26 ? 1.15 : frameMs < 10 ? 0.98 : 1)));
    zoom.raf = requestAnimationFrame(zoomFrame);
  }
  function refreshZoom() {
    if (!zoom.on) return;
    const { emoji, n } = state;
    const cells = sampleCache.cells || sampleCells(emoji, n);
    const { kinds, tone } = classifyCells(cells, state);
    let glyphs = kinds.map(() => emoji);
    if (state.mode === 'mosaic' && palette && glyphCache.glyphs) glyphs = glyphCache.glyphs;
    zoom.glyphs = glyphs; zoom.kinds = kinds; zoom.sprite = null;
    zoom.cells = cells; zoom.tone = tone;
    // focal tile: nearest to center that is a full tile (not feature/bg),
    // so the wrap lands on an identical, unshrunk, unfaded mural
    let best = null, bestD = Infinity;
    kinds.forEach((kind, i) => {
      if (kind !== 'tile') return;
      const x = i % n, y = Math.floor(i / n);
      const d = (x - (n - 1) / 2) ** 2 + (y - (n - 1) / 2) ** 2;
      if (d < bestD) { bestD = d; best = [x, y]; }
    });
    if (best) { zoom.fx = (best[0] + 0.5) / n; zoom.fy = (best[1] + 0.5) / n; }
    // focal point: a fixed point of the nesting map, p = c/(n-1) for
    // some cell c — the same relative position inside every layer, so
    // the dive stays aligned forever with zero drift. choose the
    // fixed point whose cell is most solid, nearest the center.
    let bestScore = -Infinity;
    for (let cy = 0; cy < n; cy++) {
      for (let cx = 0; cx < n; cx++) {
        const i = cy * n + cx;
        if (kinds[i] === 'bg') continue;
        const px = cx / (n - 1), py = cy / (n - 1);
        const score = cells[i].coverage -
                      Math.hypot(px - 0.5, py - 0.5) * 1.5;
        if (score > bestScore) {
          bestScore = score; zoom.fx = px; zoom.fy = py;
        }
      }
    }
    zoom.tx = zoom.fx; zoom.ty = zoom.fy;
  }
  function setZoom(on) {
    zoom.on = on;
    for (const v of ['on', 'off']) {
      const btn = $(`zoom-${v}`);
      btn.classList.toggle('on', (v === 'on') === on);
      btn.setAttribute('aria-pressed', String((v === 'on') === on));
    }
    cancelAnimationFrame(zoom.raf);
    if (on) {
      if (state.zoomIntro && !zoom.introPlayed) zoom.introArmed = true;
      $('hold-on').hidden = false;
      // let the overlay paint, then do the expensive prep in one go:
      // palette/glyph bitmaps are the freeze source if built mid-dive
      setTimeout(async () => {
        if (!zoom.on) { $('hold-on').hidden = true; return; }
        render(); // applies the animation resolution cap
        refreshZoom();
        const glyphSet = [...new Set(zoom.glyphs || [])];
        for (let i = 0; i < glyphSet.length; i++) {
          glyphBitmap(glyphSet[i]);
          if (state.mode === 'mosaic' &&
              !matchMedia('(pointer: coarse)').matches) muralDataFor(glyphSet[i]);
          if (i % 4 === 3) await new Promise(r => setTimeout(r, 0));
          if (!zoom.on) { $('hold-on').hidden = true; return; }
        }
        zoom.floorScale = 1;
        zoom.start = performance.now();
        $('hold-on').hidden = true;
        zoom.raf = requestAnimationFrame(zoomFrame);
        $('png-meta').textContent += ' · endless zoom (download grabs the current frame)';
      }, 30);
    } else {
      render();
    }
  }

  // controls
  const emojiInput = $('emoji');
  emojiInput.value = state.emoji;
  emojiInput.addEventListener('focus', () => emojiInput.select());
  emojiInput.addEventListener('input', () => {
    const g = firstGrapheme(emojiInput.value);
    if (g) { state.emoji = g; scheduleRender(); }
  });
  emojiInput.addEventListener('blur', () => { emojiInput.value = state.emoji; });

  const presets = ['🍕', '😀', '🖤', '🍄', '🐸', '🚀', '🌚', '💀', '🍓', '🛸', '🔥', '🐙'];
  for (const p of presets) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = p;
    b.title = `mural-ize ${p}`;
    b.addEventListener('click', () => {
      state.emoji = p;
      emojiInput.value = p;
      render();
    });
    $('presets').appendChild(b);
  }

  const MODE_HINTS = {
    detail: 'detail carves the features — eyes, toppings, stripes — out of the shape.',
    silhouette: 'silhouette is the pure stamp: outline filled solid with the emoji itself.',
    mosaic: 'mosaic picks an emoji per cell by color, so the mural is built from other emoji — ' +
            'restrict the palette to the target\'s family, or sample among color-nearby emoji with variety.',
  };
  function setMode(mode) {
    state.mode = mode;
    for (const m of ['detail', 'silhouette', 'mosaic']) {
      const btn = $(`mode-${m}`);
      btn.classList.toggle('on', m === mode);
      btn.setAttribute('aria-pressed', String(m === mode));
    }
    $('mode-hint').textContent = MODE_HINTS[mode];
    $('detail-wrap').style.opacity = mode === 'detail' ? '1' : '0.35';
    $('variety-wrap').style.opacity = mode === 'mosaic' ? '1' : '0.35';
    render();
  }
  function syncIntroBtn() {
    $('zoom-intro').checked = state.zoomIntro;
  }
  $('zoom-intro').addEventListener('change', e => {
    state.zoomIntro = e.target.checked;
    zoom.introPlayed = false;
    syncIntroBtn();
    if (zoom.on) setZoom(true);
    else scheduleRender();
  });
  $('png').addEventListener('click', e => {
    if (!zoom.on || !zoom.view) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const { ox, oy, size, W } = zoom.view;
    const px = (e.clientX - rect.left) / rect.width * W;
    const py = (e.clientY - rect.top) / rect.height * W;
    // escape hatch: average toward the tapped point, gradually
    zoom.tx = Math.min(1, Math.max(0, (px - ox) / size));
    zoom.ty = Math.min(1, Math.max(0, (py - oy) / size));
  });
  $('zoom-on').addEventListener('click', () => setZoom(true));
  $('zoom-off').addEventListener('click', () => setZoom(false));
  $('mode-detail').addEventListener('click', () => setMode('detail'));
  $('mode-silhouette').addEventListener('click', () => setMode('silhouette'));
  $('mode-mosaic').addEventListener('click', () => setMode('mosaic'));

  function setTextView(view) {
    state.textView = view;
    for (const v of ['mimic', 'copy']) {
      const btn = $(`view-${v}`);
      btn.classList.toggle('on', v === view);
      btn.setAttribute('aria-pressed', String(v === view));
    }
    render();
  }
  $('view-mimic').addEventListener('click', () => setTextView('mimic'));
  $('view-copy').addEventListener('click', () => setTextView('copy'));

  const res = $('res');
  res.value = state.n;
  $('res-val').textContent = `${state.n}×${state.n}`;
  res.addEventListener('input', () => {
    state.n = parseInt(res.value, 10);
    $('res-val').textContent = `${state.n}×${state.n}`;
    scheduleRender();
  });
  $('edge').addEventListener('input', e => {
    state.edge = parseInt(e.target.value, 10) / 100;
    $('edge-val').textContent = `${e.target.value}%`;
    scheduleRender();
  });
  $('detail').addEventListener('input', e => {
    state.strength = parseInt(e.target.value, 10) / 100;
    $('detail-val').textContent = `${e.target.value}%`;
    scheduleRender();
  });
  $('variety').addEventListener('input', e => {
    state.variety = parseInt(e.target.value, 10) / 100;
    $('variety-val').textContent = `${e.target.value}%`;
    scheduleRender();
  });
  const paletteSelect = $('palette-source');
  paletteSelect.value = state.paletteSource;
  paletteSelect.addEventListener('change', e => {
    state.paletteSource = e.target.value;
    scheduleRender();
  });
  const depthSelect = $('depth');
  depthSelect.value = String(state.depth);
  depthSelect.addEventListener('change', e => {
    state.depth = parseInt(e.target.value, 10);
    scheduleRender();
  });
  $('bg-tile').addEventListener('change', e => { state.bgTile = e.target.value; scheduleRender(); });
  $('feature-tile').addEventListener('change', e => { state.featureTile = e.target.value; scheduleRender(); });
  $('png-bg').addEventListener('change', e => { state.pngBg = e.target.value; scheduleRender(); });

  $('copy').addEventListener('click', async e => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(currentText);
      btn.textContent = 'copied ✓';
    } catch {
      const ta = document.createElement('textarea');
      ta.value = currentText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      btn.textContent = 'copied ✓';
    }
    setTimeout(() => { btn.textContent = 'copy'; }, 1600);
  });

  $('download').addEventListener('click', () => {
    const hex = [...state.emoji].map(c => c.codePointAt(0).toString(16)).join('-');
    $('png').toBlob(blob => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `emojji-mural-${hex}-${state.n}x${state.n}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  });

  // emoji picker: full standard set, lazy-loaded data (assets/emoji-data.js,
  // generated from unicode emoji-test.txt) so the toy itself stays light.
  const picker = $('picker'), pickerBtn = $('picker-btn');
  const pickerGrid = $('picker-grid'), pickerTabs = $('picker-tabs');
  const pickerSearch = $('picker-search'), pickerMeta = $('picker-meta');
  let pickerGroup = 0;

  function chooseEmoji(e) {
    state.emoji = e;
    emojiInput.value = e;
    render();
  }
  function renderPickerGrid(list, note) {
    pickerGrid.textContent = '';
    const frag = document.createDocumentFragment();
    for (const [emoji, name] of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = emoji;
      b.title = name;
      b.setAttribute('aria-label', name);
      b.addEventListener('click', () => { chooseEmoji(emoji); closePicker(); });
      frag.appendChild(b);
    }
    pickerGrid.appendChild(frag);
    pickerGrid.scrollTop = 0;
    pickerMeta.textContent = note;
  }
  function renderPickerGroup(i) {
    pickerGroup = i;
    [...pickerTabs.children].forEach((t, j) => t.classList.toggle('on', j === i));
    const name = emojiGroups[i][0];
    const list = groupEntries(emojiGroups[i]);
    renderPickerGrid(list, `${name.toLowerCase()} · ${list.length} emoji — newer emoji than the picker set still work by paste`);
  }
  function buildPicker() {
    pickerTabs.textContent = '';
    emojiGroups.forEach(([name], i) => {
      const t = document.createElement('button');
      t.type = 'button';
      t.textContent = name.split(' ')[0].toLowerCase();
      t.title = name;
      t.addEventListener('click', () => { pickerSearch.value = ''; renderPickerGroup(i); });
      pickerTabs.appendChild(t);
    });
    renderPickerGroup(0);
  }
  function openPicker() {
    picker.hidden = false;
    pickerBtn.setAttribute('aria-expanded', 'true');
    if (emojiGroups) { pickerSearch.focus(); return; }
    pickerMeta.textContent = 'loading emoji…';
    loadEmojiData()
      .then(() => { buildPicker(); pickerSearch.focus(); })
      .catch(() => {
        pickerMeta.textContent = 'emoji data failed to load — paste an emoji in the box instead';
      });
  }
  function closePicker() {
    picker.hidden = true;
    pickerBtn.setAttribute('aria-expanded', 'false');
  }
  pickerBtn.addEventListener('click', () => (picker.hidden ? openPicker() : closePicker()));
  document.addEventListener('click', e => {
    if (!picker.hidden && !e.target.closest('.picker-wrap')) closePicker();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !picker.hidden) { closePicker(); pickerBtn.focus(); }
  });
  pickerSearch.addEventListener('input', () => {
    if (!emojiGroups) return;
    const q = pickerSearch.value.trim().toLowerCase();
    if (!q) { renderPickerGroup(pickerGroup); return; }
    [...pickerTabs.children].forEach(t => t.classList.remove('on'));
    const matches = [];
    for (const group of emojiGroups) {
      for (const entry of groupEntries(group)) {
        if (entry[1].includes(q)) matches.push(entry);
      }
    }
    renderPickerGrid(matches.slice(0, 600),
      matches.length
        ? `${matches.length} match${matches.length === 1 ? '' : 'es'} for “${q}”${matches.length > 600 ? ' (showing first 600)' : ''}`
        : `nothing matches “${q}”`);
  });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(scheduleRender, 150);
  });

  setMode(state.mode);
  state.zoomIntro = params.get('intro') === '1';
  syncIntroBtn();
  if (params.get('zoom') === '1') setZoom(true);
}
