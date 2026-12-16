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

function muralText(kinds, n, tiles) {
  const rows = [];
  for (let y = 0; y < n; y++) {
    let row = '';
    for (let x = 0; x < n; x++) row += tiles[kinds[y * n + x]];
    rows.push(row);
  }
  return rows.join('\n');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { firstGrapheme, median, classifyCells, tileScale, muralText, BLANK };
}

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const state = {
    emoji: '🍕', mode: 'detail', n: 18, edge: 0.30, strength: 0.60,
    bgTile: '⬛️', featureTile: '⬛️', pngBg: 'dark',
  };

  // shareable state: ?e=🍕&n=18&mode=silhouette
  const params = new URLSearchParams(location.search);
  if (params.get('e')) state.emoji = firstGrapheme(params.get('e')) || state.emoji;
  if (params.get('mode') === 'silhouette') state.mode = 'silhouette';
  const pn = parseInt(params.get('n'), 10);
  if (pn >= 8 && pn <= 32) state.n = pn;

  const sample = document.createElement('canvas');
  sample.width = sample.height = 512;
  const sctx = sample.getContext('2d', { willReadFrequently: true });

  function sampleCells(emoji, n) {
    const S = sample.width;
    sctx.clearRect(0, 0, S, S);
    sctx.textAlign = 'left';
    sctx.textBaseline = 'alphabetic';
    let size = 400;
    sctx.font = `${size}px ${EMOJI_FONT}`;
    const m = sctx.measureText(emoji);
    const w = (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0);
    const h = (m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0);
    if (w > 0 && h > 0) {
      const scale = (S * 0.94) / Math.max(w, h);
      size = Math.round(size * scale);
      sctx.font = `${size}px ${EMOJI_FONT}`;
      const x = (S - w * scale) / 2 + (m.actualBoundingBoxLeft || 0) * scale;
      const y = (S - h * scale) / 2 + (m.actualBoundingBoxAscent || 0) * scale;
      sctx.fillText(emoji, x, y);
    } else {
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.font = `${Math.round(S * 0.82)}px ${EMOJI_FONT}`;
      sctx.fillText(emoji, S / 2, S / 2);
    }
    const data = sctx.getImageData(0, 0, S, S).data;
    const cellPx = S / n;
    const cells = [];
    for (let cy = 0; cy < n; cy++) {
      for (let cx = 0; cx < n; cx++) {
        let alphaSum = 0, lumSum = 0, count = 0;
        const x0 = Math.floor(cx * cellPx), x1 = Math.floor((cx + 1) * cellPx);
        const y0 = Math.floor(cy * cellPx), y1 = Math.floor((cy + 1) * cellPx);
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const i = (y * S + x) * 4;
            const a = data[i + 3] / 255;
            alphaSum += a;
            lumSum += a * (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
            count++;
          }
        }
        cells.push({
          coverage: count ? alphaSum / count : 0,
          lum: alphaSum > 0 ? lumSum / alphaSum : 0,
        });
      }
    }
    return cells;
  }

  let currentText = '';

  function render() {
    const { emoji, n } = state;
    const cells = sampleCells(emoji, n);
    const { kinds, tone } = classifyCells(cells, state);

    // text mural (the primary output)
    currentText = muralText(kinds, n, {
      bg: state.bgTile, feature: state.featureTile, tile: emoji,
    });
    const pre = $('mural');
    pre.textContent = currentText;
    // fit the whole mural in the panel: no scroll box, no cut-off rows
    const fit = Math.min(30, ((pre.clientWidth || 460) - 4) / n);
    pre.style.fontSize = `${fit}px`;
    const chars = [...currentText].length;
    const tiles = kinds.filter(k => k === 'tile').length;
    const features = kinds.filter(k => k === 'feature').length;
    $('text-meta').innerHTML =
      `${n}×${n} · ${tiles}× ${emoji}` +
      (features ? ` · ${features} feature tiles` : '') +
      ` · ${chars} chars` +
      (chars > 2000 ? ' <span class="warn">— over the 2000-char Discord limit, drop the resolution</span>' : '');

    // png (same grid, tiles shrink on features instead of swapping glyph)
    const tile = 64;
    const canvas = $('png');
    canvas.width = canvas.height = n * tile;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (state.pngBg !== 'transparent') {
      ctx.fillStyle = state.pngBg === 'dark' ? '#0a0a0c' : '#f4f1ea';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        if (kinds[i] === 'bg') continue;
        const scale = tileScale(cells[i], tone, state);
        ctx.globalAlpha = state.mode === 'detail'
          ? Math.max(0.5, 1 - Math.abs(cells[i].lum - tone) * state.strength * 0.6)
          : 1;
        ctx.font = `${Math.round(tile * 1.16 * scale)}px ${EMOJI_FONT}`;
        ctx.fillText(emoji, (x + 0.5) * tile, (y + 0.54) * tile);
      }
    }
    ctx.globalAlpha = 1;
    $('png-meta').textContent =
      `${canvas.width}×${canvas.height}px · ${state.mode} · ${state.pngBg} background`;

    const q = new URLSearchParams({ e: emoji, n: String(n), mode: state.mode });
    history.replaceState(null, '', `${location.pathname}?${q}`);
  }

  // controls
  const emojiInput = $('emoji');
  emojiInput.value = state.emoji;
  emojiInput.addEventListener('focus', () => emojiInput.select());
  emojiInput.addEventListener('input', () => {
    const g = firstGrapheme(emojiInput.value);
    if (g) { state.emoji = g; render(); }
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

  function setMode(mode) {
    state.mode = mode;
    for (const m of ['detail', 'silhouette']) {
      const btn = $(`mode-${m}`);
      btn.classList.toggle('on', m === mode);
      btn.setAttribute('aria-pressed', String(m === mode));
    }
    $('detail-wrap').style.opacity = mode === 'detail' ? '1' : '0.35';
    render();
  }
  $('mode-detail').addEventListener('click', () => setMode('detail'));
  $('mode-silhouette').addEventListener('click', () => setMode('silhouette'));

  const res = $('res');
  res.value = state.n;
  $('res-val').textContent = `${state.n}×${state.n}`;
  res.addEventListener('input', () => {
    state.n = parseInt(res.value, 10);
    $('res-val').textContent = `${state.n}×${state.n}`;
    render();
  });
  $('edge').addEventListener('input', e => {
    state.edge = parseInt(e.target.value, 10) / 100;
    $('edge-val').textContent = `${e.target.value}%`;
    render();
  });
  $('detail').addEventListener('input', e => {
    state.strength = parseInt(e.target.value, 10) / 100;
    $('detail-val').textContent = `${e.target.value}%`;
    render();
  });
  $('bg-tile').addEventListener('change', e => { state.bgTile = e.target.value; render(); });
  $('feature-tile').addEventListener('change', e => { state.featureTile = e.target.value; render(); });
  $('png-bg').addEventListener('change', e => { state.pngBg = e.target.value; render(); });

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

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 150);
  });

  setMode(state.mode);
}
