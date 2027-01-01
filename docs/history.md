# toys — history / design notes

moved out of the README during the newcomer readme pass.

## origin

oz, dec 15 2026: new ideas and rapid prototypes get pushed to
`<name>.toys.casuconsulto.click` for a rapid preview. toys are
not part of the deployment architecture — no repo of their own,
no registry entry, no manifest gate, no deploy token. they're
ideas, not projects. all toys are committed to this shared repo
under `toys/<name>/` (oz, dec 15 2026: one repo instead of
none — history from birth), and the box serves a checkout of
it, each directory as its own subdomain.

tiers:

    toy  ->  dev  ->  prod
    disposable,     preview tier: repo, canonical subdomain,
    outside the     <name>.preview vhost, born-preview switch,
    architecture    deploys through the driver
                    prod: oz flips the switch

("the driver" is the shared deployment tool for casuconsulto.click
properties, in the deploy-budget repo; "preview" is a project's
pre-release address, "prod"/canonical its public one. toy.json
field names mirror the deploy-budget registry manifest,
manifest_version 1.)

promotion as originally documented: extract into its own repo
under ozmos343 with history intact, registry entry in
deploy-budget bootstrapped with `driver/new-project.py <label>`.

## server layout

dns (porkbun): `toys` + `*.toys` A records -> cloudzy box
(172.86.85.253), one of the site's servers. no wildcard cert, no
porkbun api key on the box.

    /srv/toys-repo/         checkout of this repo (box pulls on push)
    /srv/toys-repo/toys/    toy directories, served as subdomains
    /etc/systemd/system/toys-host.service
    /etc/caddy/Caddyfile    global on_demand_tls ask + toys blocks

- 2026-12-23: toys-host gained a deploy-budget registry entry
  (`toys-host`) in the wave-0 reconcile; individual toys still
  have none, by design. promotion target is now the casuconsulto
  org, not ozmos343 as originally documented above.

- 2026-12-31: canonical moved cloudzy -> ec2 (wave4 migration:
  dns `toys` + `*.toys` -> 54.204.96.124, checkout exact-copied to
  ec2 `/srv/toys-repo`, caddy on-demand ask + proxy
  127.0.0.1:8017 because 8016 on ec2 is tasks-preview; cloudzy
  unit stopped, then disabled at the js port). same day the host
  itself ported python -> javascript/bun (`toys-host.js`,
  prod-direct, differential parity vs `toys_host.py`, which stays
  in repo + on box as rollback with the pre-port unit backup).
  resident dedicated unit: `/ask` sits in caddy's cert-issuance
  path, so no socket-activation cold start on the gate.
