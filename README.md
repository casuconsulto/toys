# toys

the rapid-prototype tier for casuconsulto.click (a personal site
made of many small projects). a new idea gets a directory in this
shared repo, `toys/<name>/`, and is immediately served as a static
site at `<name>.toys.casuconsulto.click` — no repo of its own, no
registration, no deployment pipeline. the public directory of
everything in the toybox is https://toys.casuconsulto.click/.
current toys, each live at `https://<name>.toys.casuconsulto.click/`:
`hello` (seed toy proving the tier end to end), `emojji-mural`
(one emoji in, a blown-up version of that emoji made out of that
emoji out), `suno-art-dice` (art dice for Suno style prompts),
`tree` (interactive tree view of the casuconsulto.click
estate), `shellvetica` (a unix shell inside a font), `the`
(every character wrapped in discord spoiler tags, censored one
at a time), `casu-explorer` (graphical explorer for the casu
estate), and `casu-shell` (a real casu-shell in a sandboxed web
terminal — the one toy with a backend, served by its own service
behind an explicit caddy block; its directory here is what the
directory page and the tls ask gate read).

toys are ideas, not projects: disposable, static-only, and outside
the site's deployment architecture. (the toys-host server itself
does have an entry, `toys-host`, in the deployment registry in
the deploy-budget repo; individual toys don't.) if one earns it, it is promoted
to a real project (own repo, preview address, proper deploys) —
and because every toy is structured like a project from birth,
promotion is filling in blanks, not restructuring.

## using it

the `toy` script in this repo manages the toybox:

```
./toy new <name>          scaffold toys/<name> in this repo
./toy push <name>         commit + push + server pull, verify url
./toy push <dir> [name]   import an outside dir as a toy, push
./toy list                what's in the toybox
./toy rm <name>           remove a toy (asks first)
```

pushing commits only `toys/<name>/`, pushes to GitHub, and the
server pulls the checkout it serves from. this needs write access
to the repo and ssh access to the server (`TOYS_SSH_HOST`, default
`ubuntu@54.204.96.124` — the ec2 box, canonical since 2026-12-31 —
and `TOYS_SSH_KEY`, default `~/.ssh/bouncer-aws.pem`, override the
ssh target) — it
is the site owner's workflow, not a public service. anyone can
browse the toys, though: they are public, just marked
`noindex` so search engines leave them alone.

static only — a toy that needs a backend is asking for real
architecture, and that is the promotion signal.

## shape of a toy

```
toys/<name>/
  index.html    asset paths absolute (/assets/…) so the toy works
                unchanged at its toy, preview, and canonical hosts
  assets/
  toy.json      manifest stub: label, title, description, created,
                intended canonical/preview hosts, deploy file
                lists, verify urls
  README.md     what it is, status: toy, promotion notes
```

`./toy push` generates `toy.json` if it is missing; the directory
page reads each toy's title/description from it.

## promotion

when a toy becomes a project:

1. extract `toys/<name>/` into its own repo under the
   casuconsulto GitHub org with history intact
   (`git subtree split`).
2. register it with the site's deployment tooling using the fields
   already in `toy.json` (bootstrapped with
   `driver/new-project.py <label>` in the deploy-budget repo);
   it starts life on a preview address
   (`<name>.preview.casuconsulto.click`).
3. from then on it deploys through that tooling, and the canonical
   address (`<name>.casuconsulto.click`) is switched to production
   deliberately.
4. the toy url redirects to the canonical address or is retired
   with a tombstone, so old links do not rot silently.

## how it works

- **dns**: `toys` and `*.toys` records point at the server, so any
  invented label already resolves.
- **caddy** (the web server): one wildcard site block for
  `*.toys.casuconsulto.click` with on-demand TLS, proxying to the
  toy host on `127.0.0.1:8017` (8016 on ec2 is tasks-preview) —
  see `caddy/toys.caddy`. a
  certificate is minted for a label only when the toy host's
  `/ask` endpoint approves it (the toy's directory exists), so
  random labels cannot burn Let's Encrypt rate limits.
- **toys-host** (`toys-host.js`, javascript/bun, no dependencies,
  systemd unit `toys-host.service`; ported from `toys_host.py`
  2026-12-31, python kept as rollback): routes by Host header —
  directory page at the apex, static files per toy, fallback to
  `index.html` for extensionless paths (single-page apps),
  `x-robots-tag: noindex, nofollow` and no-cache html on every
  response.
- reserved labels (`www`, `api`, `admin`, `ask`, `index`) cannot
  be toys.

## structure

- `toy` — the management CLI described above.
- `toys-host.js` — the static host (bun). `toys_host.py` — the
  python original, kept as rollback.
- `toys/<name>/` — the toys themselves.
- `caddy/toys.caddy`, `toys-host.service` — server configuration.
- `tests/` — host tests: `bun test tests/toys-host.test.js`
  (the python suite, `python3 -m unittest discover -s tests`,
  still covers the rollback original).

## history

why the tier exists and the server layout:
[docs/history.md](docs/history.md).

## glossary

| term | meaning |
|---|---|
| casuconsulto | the org that owns these projects (and its domain) |
| preview | the pre-production deployment used to check changes |
| estate | the whole set of projects and servers |
