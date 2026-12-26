# the

status: toy — an idea/prototype at
https://the.toys.casuconsulto.click/, not a project yet.
no repo of its own (committed to the shared toys repo),
no registry entry, no deploy token.

wraps every character of the input in discord spoiler tags
(`||x||` per character, spaces included), so a pasted message
arrives censored one character at a time and each block is
clicked open individually. live markup output with a copy
button, a 2000-character discord limit counter, and a clickable
preview. grapheme segmentation keeps emoji in one block;
newlines pass through unwrapped so line breaks stay line breaks;
a literal `|` is escaped as `\|`.

reveal mode does the reverse: paste a censored message in
(it auto-flips from censor mode when the paste contains
spoiler markup) and it decodes back to plain text, with the
preview blocks still clickable one at a time. plain text
outside spoilers passes through, so mixed messages work.

## promotion

when this earns it: repo under casuconsulto, source_dir filled in
toy.json, registry entry from toy.json's fields via
deploy-budget's new-project.py, born on preview
(the.preview.casuconsulto.click), prod when oz flips the
switch. the toy url then redirects or tombstones.
