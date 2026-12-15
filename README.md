# toys

the rapid-prototype tier for casuconsulto.click. oz, dec 15
2026: new ideas and rapid prototypes get pushed to
`<name>.toys.casuconsulto.click` for a rapid preview. toys are
not part of the deployment architecture — no repo, no registry
entry, no manifest gate, no deploy token. they're ideas, not
projects. the public directory of everything in the toybox is
https://toys.casuconsulto.click/.

## tiers

    toy  ->  dev  ->  prod
    disposable,     preview tier: repo, canonical subdomain,
    outside the     <name>.preview vhost, born-preview switch,
    architecture    deploys through the driver
                    prod: oz flips the switch

## using it

    toy new <name> [dir]    scaffold a project-shaped toy
    toy push <dir> [name]   rsync to the box, verify, print url
    toy list                what's in the toybox
    toy rm <name>           remove a toy (asks first)

pushing is one rsync to `/srv/toys/<name>/` on the cloudzy box.
static only — a toy that needs a backend is asking for
architecture, and that's the promotion signal.

## project-shaped from birth

a toy doesn't get a repo, but it's structured so promotion is
filling in blanks, not restructuring:

    <name>/
      index.html    root-shaped; asset paths absolute (/assets/…)
                    so it works unchanged at toy, preview, and
                    canonical hosts
      assets/
      toy.json      promotion-ready manifest stub: label, title,
                    description, created, intended canonical /
                    preview hosts, deploy_set, preview_set,
                    verify_urls — field names mirror the
                    deploy-budget registry manifest
                    (manifest_version 1)
      README.md     what it is, status: toy, promotion notes

`toy push` generates toy.json if it's missing. the directory
page reads title/description from it.

## promotion

when a toy earns it:

1. repo under ozmos343, toy dir becomes the source dir
   (fill in `source_dir` in toy.json).
2. registry entry in deploy-budget from toy.json's fields,
   bootstrapped with `driver/new-project.py <label>` —
   preview vhost, born on preview.
3. deploys through the driver from then on; prod when oz
   flips the switch.
4. the toy url redirects to canonical or tombstones, so old
   links don't rot silently.

## how it works

- dns (porkbun): `toys` + `*.toys` A records -> cloudzy box
  (172.86.85.253). invent a label, the name already resolves.
- caddy: one wildcard site block `*.toys.casuconsulto.click`
  with on-demand tls, proxying to toys-host on 127.0.0.1:8016.
  see `caddy/toys.caddy`. on-demand mints a per-toy cert only
  when toys-host's `/ask` endpoint approves the label — its
  directory exists in `/srv/toys` — so random labels can't
  burn let's encrypt rate limit. no wildcard cert, no porkbun
  api key on the box.
- toys-host (`toys_host.py`, stdlib only, systemd unit
  `toys-host.service`): routes by Host header — directory at
  the apex, static files per toy, spa fallback for
  extensionless paths, `x-robots-tag: noindex, nofollow` and
  no-cache html everywhere. public, but not for search
  engines.
- reserved labels (www, api, admin, ask, index) can't be toys.

## box layout

    /srv/toys/<name>/       toy contents (rsync target)
    /srv/toys-host/         toys_host.py (this repo, deployed)
    /etc/systemd/system/toys-host.service
    /etc/caddy/Caddyfile    global on_demand_tls ask + toys blocks

tests: `python3 -m unittest discover -s tests`
