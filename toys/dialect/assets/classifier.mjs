// dialect classifier core — pure, shared by page, casu verb, chat route.
// profile matching only; no ml training claim. verdict = resemblance.

export const ARCHIVE_PARAGRAPH =
  'Please call Stella. Ask her to bring these things with her from the store: ' +
  'Six spoons of fresh snow peas, five thick slabs of blue cheese, and maybe a snack ' +
  'for her brother Bob. We also need a small plastic snake and a big toy frog for the kids. ' +
  'She can scoop these things into three red bags, and we will go meet her Wednesday at the train station.';

export const PHRASES = [
  { id: 'archive', label: 'the archive paragraph (main)', text: ARCHIVE_PARAGRAPH,
    why: 'every reference speaker read exactly this — strongest comparison' },
  { id: 'cot-caught', label: 'cot / caught', text: 'The cot was caught by the dawn light near the pond.',
    why: 'cot–caught merger check' },
  { id: 'pin-pen', label: 'pin / pen', text: 'Pin the pen next to the tin hen.',
    why: 'pin–pen merger before nasals' },
  { id: 'mary', label: 'mary / marry / merry', text: 'Mary will marry merry Larry near the ferry.',
    why: 'three-way vowel contrast before r' },
  { id: 'rhotic', label: 'r sounds', text: 'Her brother parked the car near the harbor bar.',
    why: 'rhoticity — is r pronounced after vowels' },
  { id: 't-flap', label: 't sounds', text: 'The city kitten sat in a bottle of water.',
    why: 't-flapping vs glottal stop vs full t' },
];

const STRIP = /[ːˑʰʷʲˠ˺ʼˈˌ.\[\]()\/]/g;
const COMBINING = /[\u0300-\u036f]/g;
export function normalizeIpa(s) {
  return String(s || '').toLowerCase()
    .replace(/ɚ/g, 'ər').replace(/ɝ/g, 'ər').replace(/ɹ/g, 'r').replace(/ɻ/g, 'r')
    .replace(/t͡ʃ/g, 'ʧ').replace(/d͡ʒ/g, 'ʤ').replace(/tʃ/g, 'ʧ').replace(/dʒ/g, 'ʤ')
    .replace(COMBINING, '').replace(STRIP, '')
    .replace(/[^a-zæɑɒɔəɛɪʊʌɜʃʒθðŋɾʔʧʤɡɫ ]/g, ' ')
    .replace(/ii+/g,'i').replace(/uu+/g,'u')
    .replace(/\s+/g, ' ').trim();
}
const MULTI = ['aɪ', 'aʊ', 'ɔɪ', 'eɪ', 'oʊ', 'əʊ', 'ɪə', 'eə', 'ʊə'];
export function tokenize(s) {
  const n = normalizeIpa(s).replace(/ /g, '');
  const out = [];
  for (let i = 0; i < n.length;) {
    const two = n.slice(i, i + 2);
    if (MULTI.includes(two)) { out.push(two); i += 2; }
    else { out.push(n[i]); i++; }
  }
  return out;
}
const VOWELS = new Set(['a', 'æ', 'ɑ', 'ɒ', 'ɔ', 'ə', 'ɛ', 'ɪ', 'ʊ', 'ʌ', 'ɜ', 'i', 'u', 'e', 'o', 'y',
  'aɪ', 'aʊ', 'ɔɪ', 'eɪ', 'oʊ', 'əʊ', 'ɪə', 'eə', 'ʊə']);
export function features(s) {
  const t = tokenize(s);
  const n = Math.max(t.length, 1);
  const count = x => t.filter(y => y === x).length;
  const vowels = t.filter(x => VOWELS.has(x)).length || 1;
  const f = {};
  for (const x of t) f['u:' + x] = (f['u:' + x] || 0) + 1 / n;
  for (let i = 0; i + 1 < t.length; i++) {
    const b = 'b:' + t[i] + t[i + 1];
    f[b] = (f[b] || 0) + 1 / n;
  }
  // targeted features, scaled up so they can move the verdict
  const W = 3;
  f['x:rhotic'] = W * count('r') / vowels;
  f['x:flap'] = W * count('ɾ') / n * 10;
  f['x:glottal'] = W * count('ʔ') / n * 10;
  f['x:dark-l'] = W * count('ɫ') / n * 10;
  const cot = count('ɑ') + count('ɒ'), caught = count('ɔ');
  f['x:caught-share'] = W * (cot + caught ? caught / (cot + caught) : 0);
  f['x:ae-share'] = W * count('æ') / vowels;
  f['x:schwa-share'] = W * count('ə') / vowels;
  f['x:ou-share'] = W * (count('oʊ') + count('əʊ')) / vowels;
  f['x:ou-fronted'] = W * (count('oʊ') + count('əʊ') ? count('əʊ') / (count('oʊ') + count('əʊ')) : 0);
  return { vec: f, tokens: t.length, raw: {
    rhoticPerVowel: +(count('r') / vowels).toFixed(3),
    flaps: count('ɾ'), glottals: count('ʔ'), darkL: count('ɫ'),
    cotVowels: cot, caughtVowels: caught,
    caughtShare: cot + caught ? +(caught / (cot + caught)).toFixed(3) : null,
  } };
}
export function centroid(vecs) {
  const c = {};
  for (const v of vecs) for (const [k, x] of Object.entries(v)) c[k] = (c[k] || 0) + x / vecs.length;
  return c;
}
function dist(a, b) {
  let s = 0;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) { const d = (a[k] || 0) - (b[k] || 0); s += d * d; }
  return Math.sqrt(s);
}
// profiles: {speakers:[{place,region,vec}], coverage:[{region,speakers}]}
// kNN (k=5, distance-weighted) over reference speakers; weights u2/b0.3/x1
// chosen on held-out split, accuracy published in methodology.
const WEIGHT = k => k[0] === 'u' ? 2 : k[0] === 'b' ? 0.3 : 1;
export function classify(ipa, profiles) {
  const { vec, tokens, raw } = features(ipa);
  if (tokens < 8) return { error: 'too little ipa to classify — read the full paragraph', tokens };
  const dists = profiles.speakers.map(sp => {
    let d = 0;
    const keys = new Set([...Object.keys(vec), ...Object.keys(sp.vec)]);
    for (const k of keys) { const diff = WEIGHT(k) * ((vec[k] || 0) - (sp.vec[k] || 0)); d += diff * diff; }
    return { place: sp.place, region: sp.region, distance: Math.sqrt(d) };
  }).sort((a, b) => a.distance - b.distance);
  const vote = {}, counts = {};
  for (const c of profiles.coverage) counts[c.region] = c.speakers;
  for (const d of dists.slice(0, 5)) vote[d.region] = (vote[d.region] || 0) + 1 / (d.distance + 0.01);
  const totalVote = Object.values(vote).reduce((a, b) => a + b, 0);
  const regions = Object.entries(counts).map(([name, count]) => ({
    name, count, voteShare: +((vote[name] || 0) / totalVote).toFixed(3),
    distance: +(dists.find(d => d.region === name)?.distance ?? 9).toFixed(4),
  })).sort((a, b) => b.voteShare - a.voteShare || a.distance - b.distance);
  const placeMap = {};
  for (const d of dists.slice(0, 15)) {
    placeMap[d.place] ||= { name: d.place, region: d.region, count: 0, distance: +d.distance.toFixed(4) };
    placeMap[d.place].count++;
  }
  const places = Object.values(placeMap).sort((a, b) => a.distance - b.distance).slice(0, 8);
  const margin = regions[0].voteShare - (regions[1]?.voteShare || 0);
  const thickness = Math.min(1, regions[0].count / 30);
  const confidence = +Math.min(0.9, (0.25 + margin) * (0.6 + 0.4 * thickness)).toFixed(2);
  const evidence = [];
  evidence.push(raw.rhoticPerVowel > 0.12
    ? `rhotic: r after vowels present (${raw.rhoticPerVowel}/vowel) — points us/canada/ireland`
    : `non-rhotic or r-light (${raw.rhoticPerVowel}/vowel) — points uk/au/nz/us-east/south`);
  if (raw.caughtShare !== null) evidence.push(raw.caughtShare < 0.15
    ? `cot–caught merged or caught absent (caught share ${raw.caughtShare})`
    : `cot–caught contrast kept (caught share ${raw.caughtShare})`);
  if (raw.flaps) evidence.push(`t-flapping present (${raw.flaps} flaps) — north american marker`);
  if (raw.glottals) evidence.push(`glottal stops present (${raw.glottals}) — uk/urban marker`);
  if (raw.darkL) evidence.push(`dark l present (${raw.darkL})`);
  evidence.push(`nearest reference speakers: ${dists.slice(0, 3).map(d => d.place).join('; ')}`);
  return { verdict: regions[0].name, confidence, regions: regions.slice(0, 6),
    places, evidence, features: raw, tokens,
    note: 'resemblance to reference speakers, not identity; classifies the attempt' };
}
