# shellvetica

status: toy — an idea/prototype at
https://shellvetica.toys.casuconsulto.click/, not a project yet.
no repo of its own (committed to the shared toys repo),
no registry entry, no deploy token.

a textarea set in eieio's Shellvetica font
(https://eieio.games/shellvetica/), a unix-like shell implemented
entirely in TrueType shaping rules. the shell is the font; this
page only holds the textarea and a few typing helpers (enter key
inserts ` \ $`, command chips, reset, copy session).

`assets/Shellvetica.ttf` is eieio's font as downloaded
(sha256 7b4e6ae70ca9a248c302c3e2c1bfa0ea542590b1b048733955038b6c8d19608a),
glyphs from Wei Huang's Fragment Mono, SIL OFL 1.1 —
see `assets/OFL.txt`.

the shell box geometry (54ch wide, clip-path, safari
writing-mode/ss01 path) follows eieio's own demo css; the font's
shaping assumes that run width and stacks output lines below the
one physical line of text.

## promotion

when this earns it: repo under casuconsulto, source_dir filled in
toy.json, registry entry from toy.json's fields via
deploy-budget's new-project.py, born on preview
(shellvetica.preview.casuconsulto.click), prod when oz flips the
switch. the toy url then redirects or tombstones.
