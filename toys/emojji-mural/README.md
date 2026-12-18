# emojji-mural

status: toy — an idea/prototype at
https://emojji-mural.toys.casuconsulto.click/, not a project yet.
no repo of its own (committed to the shared toys repo),
no registry entry, no deploy token.

one emoji in, a blown-up version of that emoji made out of that
emoji out. copy-paste text mural first (that's the point — Nik
used to hand-build emoji murals/collages), png export second.
detail mode carves interior features (eyes, toppings) out of the
silhouette; silhouette mode is the pure stamp; mosaic mode picks
an emoji per cell by average color from a palette measured on the
visitor's device (all emoji / target's family / close family,
variety sampling among color-nearby emoji, seeded so murals are
stable). fractal depth stamps murals as png tiles, recursively.
the text preview mimics the png via css transforms (scale/fade
per element) or shows literal copy tiles. sampling is
coverage + brightness per grid cell off a hidden canvas, so the
mural depends on the visitor's emoji font. the picker dropdown
carries the full standard set (3,773 fully-qualified emoji,
unicode 15.1, generated into assets/emoji-data.js by
tools/build-emoji-data.py, lazy-loaded on first open) with
category tabs and name search; anything newer still works by
paste. blank tiles are braille-blank spacers (U+2800) so they
hold their cell when pasted into chat.

born 2026-12-16 from oz + Nik talking murals.

## promotion

when this earns it: repo under ozmos343, source_dir filled in
toy.json, registry entry from toy.json's fields via
deploy-budget's new-project.py, born on preview
(emojji-mural.preview.casuconsulto.click), prod when oz flips the
switch. the toy url then redirects or tombstones.

fractal png resolution doubles per depth level (capped 6144px);
endless zoom drostes into a focal tile on the page. renders are
cached/coalesced (sample + mosaic match + sprite) so sliders
don't drag.

mosaic palette sources, formalized: family = unicode group,
close family = unicode subgroup, similar = top-72 by measured
fingerprint similarity (4x4 alpha shape signature + coverage +
average color, palette cache v3). variety sampling temperature
scales with the slider so high variety actually spreads picks.
endless zoom renders procedurally per frame (culled recursion,
glyph bitmap stamps) at native resolution, and ignores the
fractal depth setting (that governs the still png only): one
piece of math, recursion computed from cell size, tiles
crossfading from glyph to sub-mural in place as they grow.
base view reads as depth 2 (tiles are murals, recognizable);
deeper structure resolves while diving. it starts at the still
image's exact alignment and zooms immediately — no fade, no
offset seam (one honest jump only if the still depth isn't 2).
the focal point is a fixed point of the nesting map (same
relative spot inside every layer), so the dive stays aligned
with zero drift; tap/click steers it, closing a constant
fraction of the remaining distance per second so guidance
feels the same at any depth. in mosaic mode each tile recurses
into its own emoji's mural (family/close/similar resolve
per-tile-emoji), never back to the target. expensive prep
(palette, glyph bitmaps) happens behind a "hold on…" overlay
before the dive; an adaptive recursion floor trades detail for
frame rate instead of freezing. touch devices get a diet:
2048px canvas cap, halved sampling/glyph bitmaps, lazy
sub-mural data (built only for tiles actually dived into) —
a 6138px canvas or ~90 prebuilt sub-murals kills the ios tab.
sub-mural builds are budgeted per frame (parent mural as
fallback until data lands) and caches evict oldest-entry,
never clear wholesale: each dive layer multiplies distinct
glyphs, and a wholesale clear rebuilds everything at once a
layer or two in — that avalanche is what killed the tab.
single-emoji break-apart intro is an off-by-default checkbox,
plays once per arming.
