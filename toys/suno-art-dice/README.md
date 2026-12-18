# suno art dice

art dice for suno: mash genre lanes, aesthetics, instruments, vocals,
production, mood, rhythm, era, structure metatags, and wildcards into a
style prompt under 1000 chars. lock slots, reroll slots, build your own
templates (localStorage), history + favorites, full dataset browser.
theatrical slot-machine roll: fullscreen wheels, randomized rates/
finish order, locks hold, tap/esc to skip, values flip back into
their slots then scroll to the style prompt. 🎰 slot mode checkbox
next to roll makes the normal roll button theatrical (persisted).

dataset: every noise at once genre list (glenn mcdonald, 6,280 genres)
merged with curated world/micro genres (circus/vaudeville/cabaret lanes
seeded 2026-12-17) + suno tag vocabularies. 8,502 tags total at birth; 9,912 after 2026-12-17 audit vs usesuno playbooks/reference, roo 10,000-prompt count, hookgenius tag analyses, stayen metatag reference (added harmony/arc/exclude categories, plain band/orchestra basics, compound phrases).
not literally every genre on earth. yet.

status: toy, live at https://suno-art-dice.toys.casuconsulto.click/
(also https://ozmos343.github.io/suno-art-dice/). toys copy uses
absolute /assets/ paths + noindex; this repo keeps relative paths for
the github pages subpath.
harness expansion: log in in the toy with the passcode (POST
api.casuconsulto.click/harness/auth, 24h session in localStorage);
paste-token is an advanced fallback only.
rebuild data: `python3 tools/build_data.py`
