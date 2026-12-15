#!/usr/bin/env python3
"""toys-host: the rapid-prototype tier for casuconsulto.click.

oz, dec 15 2026: new ideas and rapid prototypes get pushed to
<name>.toys.casuconsulto.click for a rapid preview. toys are not
part of the deployment architecture — no registry entry, no
manifest gate, no deploy token, no repo. they are ideas, not
projects. a toy that earns it gets promoted: dev (preview tier,
born-preview project) and then prod (oz flips the switch).

shape:

- wildcard dns `*.toys.casuconsulto.click` + `toys.…` -> cloudzy
  box (porkbun). invent a label, the name already resolves.
- caddy holds one wildcard site block for `*.toys.…` with
  on-demand tls, proxying here (127.0.0.1:8016). the ask
  endpoint below is what keeps on-demand honest: caddy only
  mints a cert for a label whose directory actually exists in
  the repo checkout (/srv/toys-repo/toys), so random labels can't burn let's encrypt rate
  limit. `toys.casuconsulto.click` itself is a normal explicit
  vhost with a normal cert.
- this service routes by Host header:
    toys.casuconsulto.click        -> public directory of toys
    <name>.toys.casuconsulto.click -> static files from
                                      toys/<name>/ in the checkout
  static only. a toy that needs a backend is asking for
  architecture, and that is the promotion signal, not a toys
  feature.
- every response carries `x-robots-tag: noindex, nofollow`;
  html is `no-cache, must-revalidate`. public, but not for
  search engines and never for a stale cache's opinion.
- each toy directory is project-shaped from birth (index.html,
  assets/, toy.json, README.md — see the toys repo README) so
  promotion is filling in blanks, not restructuring. the
  directory reads toy.json for title/description when present.

all toys are committed to the shared toys repo under
toys/<name>/; the box serves a checkout of that repo, each
directory as its own subdomain. pushing a toy is `toy push
<name>`: commit, push, box pulls, url verified.

env: TOYS_ROOT (default /srv/toys-repo/toys),
TOYS_HOST_PORT (default 8016).
stdlib only.
"""

import html
import json
import mimetypes
import os
import re
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

TOYS_ROOT = Path(os.environ.get("TOYS_ROOT", "/srv/toys-repo/toys"))
PORT = int(os.environ.get("TOYS_HOST_PORT", "8016"))
BASE_HOST = "toys.casuconsulto.click"
LABEL_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}$")
RESERVED = {"www", "api", "admin", "ask", "index"}


def valid_label(label):
    return bool(LABEL_RE.match(label or "")) and label not in RESERVED


def toy_dir(root, label):
    if not valid_label(label):
        return None
    path = root / label
    return path if path.is_dir() else None


def ask_ok(root, domain):
    """caddy on-demand tls ask: approve only real toys."""
    domain = (domain or "").strip().lower().rstrip(".")
    if domain == BASE_HOST:
        return True
    suffix = "." + BASE_HOST
    if not domain.endswith(suffix):
        return False
    label = domain[: -len(suffix)]
    if "." in label:
        return False
    return toy_dir(root, label) is not None


def read_toy_meta(path):
    meta = {}
    try:
        data = json.loads((path / "toy.json").read_text())
        if isinstance(data, dict):
            meta = data
    except (OSError, ValueError):
        pass
    return meta


def list_toys(root):
    toys = []
    if not root.is_dir():
        return toys
    for entry in sorted(root.iterdir()):
        if not entry.is_dir() or not valid_label(entry.name):
            continue
        meta = read_toy_meta(entry)
        files = [p for p in entry.rglob("*") if p.is_file()]
        mtime = max((p.stat().st_mtime for p in files),
                    default=entry.stat().st_mtime)
        toys.append({
            "name": entry.name,
            "url": f"https://{entry.name}.{BASE_HOST}/",
            "title": meta.get("title") or entry.name,
            "description": meta.get("description") or "",
            "created": meta.get("created") or "",
            "updated": datetime.fromtimestamp(
                mtime, timezone.utc).strftime("%Y-%m-%d"),
            "files": len(files),
            "bytes": sum(p.stat().st_size for p in files),
        })
    toys.sort(key=lambda t: t["updated"], reverse=True)
    return toys


def directory_page(toys):
    rows = []
    for t in toys:
        desc = (f'<span class="desc">{html.escape(t["description"])}</span>'
                if t["description"] else "")
        rows.append(
            f'<li><a href="{html.escape(t["url"])}">'
            f'{html.escape(t["title"])}</a> '
            f'<span class="host">{html.escape(t["name"])}.{BASE_HOST}</span>'
            f'{desc}'
            f'<span class="meta">updated {t["updated"]} · '
            f'{t["files"]} files</span></li>')
    listing = "\n".join(rows) or '<li class="empty">no toys yet.</li>'
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>toys — casuconsulto.click</title>
<style>
body{{background:#0a0a0c;color:#e8e8e8;font-family:ui-monospace,monospace;
margin:0;padding:2rem 1.25rem;max-width:44rem}}
h1{{font-size:1.4rem;letter-spacing:.05em}}
h1 .dot{{color:#39ff6a}}
p{{color:#9a9aa3;line-height:1.5}}
ul{{list-style:none;padding:0}}
li{{border-top:1px solid #26262c;padding:.8rem 0}}
a{{color:#39ff6a;text-decoration:none;font-size:1.05rem}}
a:hover{{text-decoration:underline}}
.host{{color:#6a6a73;font-size:.85rem;margin-left:.5rem}}
.desc{{display:block;color:#c9c9d1;margin-top:.25rem}}
.meta{{display:block;color:#6a6a73;font-size:.8rem;margin-top:.25rem}}
</style></head><body>
<h1>toys<span class="dot">.</span></h1>
<p>rapid prototypes and half-formed ideas. not projects — yet.
anything here can be promoted to dev, then prod, or quietly
die in the toybox.</p>
<ul>
{listing}
</ul>
</body></html>
"""


def safe_join(root, url_path):
    """join url_path under root, refusing traversal outside it."""
    rel = unquote(url_path).lstrip("/")
    target = (root / rel).resolve()
    if target != root.resolve() and root.resolve() not in target.parents:
        return None
    return target


def resolve_file(root, label, url_path):
    """static file for a toy host, with spa fallback for
    extensionless paths. returns Path or None."""
    base = toy_dir(root, label)
    if base is None:
        return None
    target = safe_join(base, url_path)
    if target is None:
        return None
    if target.is_dir():
        index = target / "index.html"
        return index if index.is_file() else None
    if target.is_file():
        return target
    if "." not in Path(url_path).name:
        index = base / "index.html"
        if index.is_file():
            return index
    return None


class Handler(BaseHTTPRequestHandler):
    root = TOYS_ROOT

    def log_message(self, fmt, *args):
        print(f"{self.headers.get('Host', '-')} "
              f"{self.command} {self.path}", flush=True)

    def do_GET(self):
        self.handle_request(head=False)

    def do_HEAD(self):
        self.handle_request(head=True)

    def send_body(self, status, body, ctype, head=False):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        if ctype.startswith("text/html"):
            self.send_header("Cache-Control", "no-cache, must-revalidate")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        if not head:
            self.wfile.write(body)

    def handle_request(self, head=False):
        parsed = urlparse(self.path)
        path = parsed.path
        host = (self.headers.get("Host") or "").split(":")[0].lower()

        # caddy on-demand tls ask endpoint (localhost only in
        # practice: caddy asks from 127.0.0.1, and the answer
        # reveals nothing beyond "this toy exists", which the
        # public directory already says).
        if path == "/ask":
            domain = parse_qs(parsed.query).get("domain", [""])[0]
            ok = ask_ok(self.root, domain)
            self.send_body(200 if ok else 404,
                           "ok\n" if ok else "no such toy\n",
                           "text/plain", head)
            return

        if host == BASE_HOST:
            if path in ("/", "/index.html"):
                self.send_body(200, directory_page(list_toys(self.root)),
                               "text/html; charset=utf-8", head)
            elif path == "/api/toys":
                self.send_body(200, json.dumps(list_toys(self.root)),
                               "application/json", head)
            else:
                self.send_body(404, "not here. try /\n",
                               "text/plain", head)
            return

        suffix = "." + BASE_HOST
        if host.endswith(suffix):
            label = host[: -len(suffix)]
            if "." not in label:
                target = resolve_file(self.root, label, path)
                if target is not None:
                    ctype = (mimetypes.guess_type(target.name)[0]
                             or "application/octet-stream")
                    if ctype.startswith("text/") or \
                            ctype in ("application/javascript",
                                      "application/json"):
                        ctype += "; charset=utf-8"
                    self.send_body(200, target.read_bytes(), ctype, head)
                    return
                if toy_dir(self.root, label) is None:
                    self.send_body(
                        404, f"no toy named {label} in the toybox.\n",
                        "text/plain", head)
                    return
        self.send_body(404, "not a toy host.\n", "text/plain", head)


def make_server(port=PORT, root=TOYS_ROOT):
    handler = type("BoundHandler", (Handler,), {"root": Path(root)})
    return ThreadingHTTPServer(("127.0.0.1", port), handler)


if __name__ == "__main__":
    print(f"toys-host on 127.0.0.1:{PORT}, root {TOYS_ROOT}", flush=True)
    make_server().serve_forever()
