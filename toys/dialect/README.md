# dialect detector

read a paragraph, the phonemes place the accent. guest mode first:
hand someone the phone, they read, verdict card shows. spec:
~/workspace/specs/dialect-detector.md (tx tx-1c959c3d277d).

## surfaces (parity: same classifier module everywhere)

- page: public/index.html, classifier in browser, profiles static json.
  recording processed on-device (transformers.js wav2vec2 phoneme model)
  when it loads; if it cannot, recording goes nowhere and ipa paste is
  the route. consent + opt-in save on page.
- casu verb: `casu dialect classify <ipa...>` | `phrases` | `coverage`
- chat route: tacitus runs `casu dialect classify` on ipa oz/guest sends.

## data

speech accent archive, george mason university (accent.gmu.edu),
english-native samples only, ipa transcriptions + birth place,
CC-BY-NC-SA 4.0. no audio scraped or hosted. robots.txt absent
(404, checked 2027-01-02); polite 350ms rate, cached pages in
data/pages (not committed), derived speakers/profiles committed with
attribution. held-out accuracy in data/coverage.json + page methodology.

## build

bun scripts/scrape.mjs        # resumable archive cache
bun scripts/build-profiles.mjs
bun scripts/build.mjs         # assemble public/assets + og
bun test
