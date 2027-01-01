#!/usr/bin/env bun
// toys-host: the rapid-prototype tier for casuconsulto.click.
//
// javascript/bun port of toys_host.py (2026-12-31, oz python->js
// prod-direct). behavior parity with the python original is the
// spec: routes, status, headers, bodies. python kept in repo and
// on the box as rollback (unit backup toys-host.service.pre-js-port).
//
// shape:
// - wildcard dns `*.toys.casuconsulto.click` + `toys.…` -> ec2.
//   invent a label, the name already resolves.
// - caddy holds one wildcard site block for `*.toys.…` with
//   on-demand tls, proxying here (127.0.0.1:8017 on ec2; 8016 is
//   tasks-preview there). the ask endpoint below is what keeps
//   on-demand honest: caddy only mints a cert for a label whose
//   directory actually exists in the repo checkout
//   (/srv/toys-repo/toys), so random labels can't burn let's
//   encrypt rate limit. `toys.casuconsulto.click` itself is a
//   normal explicit vhost with a normal cert.
// - this service routes by Host header:
//     toys.casuconsulto.click        -> public directory of toys
//     <name>.toys.casuconsulto.click -> static files from
//                                       toys/<name>/ in the checkout
//   static only. a toy that needs a backend is asking for
//   architecture, and that is the promotion signal, not a toys
//   feature.
// - every response carries `x-robots-tag: noindex, nofollow`;
//   html is `no-cache, must-revalidate`. public, but not for
//   search engines and never for a stale cache's opinion.
// - each toy directory is project-shaped from birth (index.html,
//   assets/, toy.json, README.md — see the toys repo README) so
//   promotion is filling in blanks, not restructuring. the
//   directory reads toy.json for title/description when present.
//
// tenancy: toys-host/toys-host@prod is the only environment (no
// preview/dev). resident dedicated unit, not a shared-services
// pool tenant and not socket-activated: /ask sits in caddy's
// cert-issuance path for every toy label, so the gate must answer
// without a cold start, and host-based wildcard routing plus the
// ask gate is infrastructure, not a tenant route. memory cost of
// resident bun (~35mb rss) is the price; caps sized for it.
//
// env: TOYS_ROOT (default /srv/toys-repo/toys),
// TOYS_HOST_PORT (default 8016; ec2 unit sets 8017).
// no dependencies.

import { createServer } from "node:http";
import {
  existsSync, readFileSync, readdirSync, realpathSync, statSync,
} from "node:fs";
import { basename, join, resolve, sep } from "node:path";

export const BASE_HOST = "toys.casuconsulto.click";
const LABEL_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const RESERVED = new Set(["www", "api", "admin", "ask", "index"]);

export function validLabel(label) {
  return LABEL_RE.test(label || "") && !RESERVED.has(label);
}

function isDir(p) {
  try { return statSync(p).isDirectory(); } catch { return false; }
}
function isFile(p) {
  try { return statSync(p).isFile(); } catch { return false; }
}

export function toyDir(root, label) {
  if (!validLabel(label)) return null;
  const path = join(root, label);
  return isDir(path) ? path : null;
}

// caddy on-demand tls ask: approve only real toys.
export function askOk(root, domain) {
  domain = (domain || "").trim().toLowerCase().replace(/\.+$/, "");
  if (domain === BASE_HOST) return true;
  const suffix = "." + BASE_HOST;
  if (!domain.endsWith(suffix)) return false;
  const label = domain.slice(0, -suffix.length);
  if (label.includes(".")) return false;
  return toyDir(root, label) !== null;
}

function readToyMeta(path) {
  try {
    const data = JSON.parse(readFileSync(join(path, "toy.json"), "utf8"));
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch { /* missing/invalid meta is empty meta, as in python */ }
  return {};
}

// recursive file list; symlinked files count, symlinked dirs are
// not descended (python Path.rglob behavior).
function walkFiles(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, out);
    else if (isFile(p)) out.push(p);
  }
  return out;
}

export function listToys(root) {
  const toys = [];
  if (!isDir(root)) return toys;
  for (const name of readdirSync(root).sort()) {
    const entry = join(root, name);
    if (!isDir(entry) || !validLabel(name)) continue;
    const meta = readToyMeta(entry);
    const files = walkFiles(entry);
    // python: max file mtime, dir mtime only when no files
    let mtime = files.length ? -Infinity : statSync(entry).mtimeMs / 1000;
    let bytes = 0;
    for (const f of files) {
      const st = statSync(f);
      bytes += st.size;
      mtime = Math.max(mtime, st.mtimeMs / 1000);
    }
    toys.push({
      name,
      url: `https://${name}.${BASE_HOST}/`,
      title: meta.title || name,
      description: meta.description || "",
      created: meta.created || "",
      updated: new Date(mtime * 1000).toISOString().slice(0, 10),
      files: files.length,
      bytes,
    });
  }
  // stable sort, newest first (python sort is stable too)
  toys.sort((a, b) => (a.updated < b.updated ? 1 : a.updated > b.updated ? -1 : 0));
  return toys;
}

// python html.escape(s, quote=True)
export function htmlEscape(s) {
  return String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
}

export function directoryPage(toys) {
  const rows = toys.map((t) => {
    const desc = t.description
      ? `<span class="desc">${htmlEscape(t.description)}</span>` : "";
    return `<li><a href="${htmlEscape(t.url)}">` +
      `${htmlEscape(t.title)}</a> ` +
      `<span class="host">${htmlEscape(t.name)}.${BASE_HOST}</span>` +
      `${desc}` +
      `<span class="meta">updated ${t.updated} · ` +
      `${t.files} files</span></li>`;
  });
  const listing = rows.join("\n") || '<li class="empty">no toys yet.</li>';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>toys — casuconsulto.click</title>
<style>
body{background:#0a0a0c;color:#e8e8e8;font-family:ui-monospace,monospace;
margin:0;padding:2rem 1.25rem;max-width:44rem}
h1{font-size:1.4rem;letter-spacing:.05em}
h1 .dot{color:#39ff6a}
p{color:#9a9aa3;line-height:1.5}
ul{list-style:none;padding:0}
li{border-top:1px solid #26262c;padding:.8rem 0}
a{color:#39ff6a;text-decoration:none;font-size:1.05rem}
a:hover{text-decoration:underline}
.host{color:#6a6a73;font-size:.85rem;margin-left:.5rem}
.desc{display:block;color:#c9c9d1;margin-top:.25rem}
.meta{display:block;color:#6a6a73;font-size:.8rem;margin-top:.25rem}
</style></head><body>
<h1>toys<span class="dot">.</span></h1>
<p>rapid prototypes and half-formed ideas. not projects — yet.
anything here can be promoted to dev, then prod, or quietly
die in the toybox.</p>
<ul>
${listing}
</ul>
</body></html>
`;
}

// python urllib.parse.unquote: %XX bytes decoded utf-8 with
// replacement, never throws.
export function unquote(s) {
  const bytes = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "%" && /^[0-9a-fA-F]{2}$/.test(s.slice(i + 1, i + 3))) {
      bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      for (const b of new TextEncoder().encode(s[i])) bytes.push(b);
    }
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
}

// resolve symlinks for the existing ancestor chain, like
// python Path.resolve() on a possibly-nonexistent path.
function resolvePath(p) {
  let cur = resolve(p);
  const rest = [];
  while (!existsSync(cur)) {
    const parent = resolve(cur, "..");
    if (parent === cur) break;
    rest.unshift(basename(cur));
    cur = parent;
  }
  try { cur = realpathSync(cur); } catch { /* keep lexical */ }
  return rest.length ? join(cur, ...rest) : cur;
}

// join url_path under root, refusing traversal outside it.
export function safeJoin(root, urlPath) {
  const rel = unquote(urlPath).replace(/^\/+/, "");
  if (rel.includes("\0")) return null;
  const target = resolvePath(join(root, rel));
  const base = resolvePath(root);
  if (target !== base && !target.startsWith(base + sep)) return null;
  return target;
}

// static file for a toy host, with spa fallback for
// extensionless paths. returns path or null.
export function resolveFile(root, label, urlPath) {
  const base = toyDir(root, label);
  if (base === null) return null;
  const target = safeJoin(base, urlPath);
  if (target === null) return null;
  if (isDir(target)) {
    const index = join(target, "index.html");
    return isFile(index) ? index : null;
  }
  if (isFile(target)) return target;
  const name = urlPath.replace(/\/+$/, "").split("/").pop() || "";
  if (!name.includes(".")) {
    const index = join(base, "index.html");
    if (isFile(index)) return index;
  }
  return null;
}

// python mimetypes.guess_type subset (3.12 table) for extensions
// toys plausibly ship; unknown -> application/octet-stream, same
// as python's None fallback in the handler.
const MIME = {
  html: "text/html", htm: "text/html", js: "text/javascript",
  mjs: "text/javascript", css: "text/css", json: "application/json",
  svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg",
  jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  avif: "image/avif", ico: "image/vnd.microsoft.icon",
  bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf",
  otf: "font/otf", eot: "application/vnd.ms-fontobject",
  mp3: "audio/mpeg", ogg: "audio/ogg", opus: "audio/ogg",
  wav: "audio/x-wav", flac: "audio/flac", aac: "audio/aac",
  mid: "audio/sp-midi", mp4: "video/mp4", webm: "video/webm",
  mov: "video/quicktime", wasm: "application/wasm",
  txt: "text/plain", md: "text/markdown", xml: "application/xml",
  pdf: "application/pdf", zip: "application/zip",
  rar: "application/vnd.rar", "7z": "application/x-7z-compressed",
  tar: "application/x-tar", glb: "model/gltf-binary",
  gltf: "model/gltf+json", bin: "application/octet-stream",
  webmanifest: "application/manifest+json",
  rss: "application/x-rss+xml", atom: "application/atom+xml",
  csv: "text/csv", sh: "text/x-sh", py: "text/x-python",
  ts: "text/vnd.trolltech.linguist",
};

export function guessType(name) {
  const lower = basename(name).toLowerCase();
  if (lower.endsWith(".tar.gz") || lower.endsWith(".tgz")) {
    return "application/x-tar";
  }
  const dot = lower.lastIndexOf(".");
  if (dot <= 0) return null;
  return MIME[lower.slice(dot + 1)] || null;
}

// python json.dumps default: ", "/": " separators, ensure_ascii.
function pyJsonString(s) {
  let out = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], code = s.charCodeAt(i);
    if (c === '"') out += '\\"';
    else if (c === "\\") out += "\\\\";
    else if (c === "\n") out += "\\n";
    else if (c === "\r") out += "\\r";
    else if (c === "\t") out += "\\t";
    else if (c === "\b") out += "\\b";
    else if (c === "\f") out += "\\f";
    else if (code < 0x20 || code > 0x7e) {
      out += "\\u" + code.toString(16).padStart(4, "0");
    } else out += c;
  }
  return out + '"';
}

function pyJsonValue(v) {
  if (typeof v === "string") return pyJsonString(v);
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v === null) return "null";
  return pyJsonString(String(v));
}

export function toysJson(toys) {
  const items = toys.map((t) =>
    "{" + Object.entries(t)
      .map(([k, v]) => `${pyJsonString(k)}: ${pyJsonValue(v)}`)
      .join(", ") + "}");
  return "[" + items.join(", ") + "]";
}

// python parse_qs: blank values dropped, + is space.
function queryParam(query, key) {
  for (const pair of query.split("&")) {
    if (!pair) continue;
    const eq = pair.indexOf("=");
    const k = unquote((eq < 0 ? pair : pair.slice(0, eq)).replace(/\+/g, " "));
    if (k !== key) continue;
    const v = eq < 0 ? "" : unquote(pair.slice(eq + 1).replace(/\+/g, " "));
    if (v !== "") return v;
  }
  return "";
}

export function handle(root, method, rawUrl, hostHeader) {
  // returns {status, body:Buffer, ctype}
  const reply = (status, body, ctype) => ({
    status,
    body: Buffer.isBuffer(body) ? body : Buffer.from(body),
    ctype,
  });

  if (method !== "GET" && method !== "HEAD") {
    // BaseHTTPRequestHandler's 501 (python 3.12 send_error),
    // body preserved; it carries no robots/cache headers.
    return {
      ...reply(501,
        "<!DOCTYPE HTML>\n" +
        '<html lang="en">\n' +
        "    <head>\n" +
        '        <meta charset="utf-8">\n' +
        "        <title>Error response</title>\n" +
        "    </head>\n" +
        "    <body>\n" +
        "        <h1>Error response</h1>\n" +
        "        <p>Error code: 501</p>\n" +
        `        <p>Message: Unsupported method ('${method}').</p>\n` +
        "        <p>Error code explanation: 501 - " +
        "Server does not support this operation.</p>\n" +
        "    </body>\n" +
        "</html>\n",
        "text/html;charset=utf-8"),
      bare: true,
    };
  }

  let url = rawUrl || "/";
  const scheme = url.match(/^https?:\/\/[^/]*/i);
  if (scheme) url = url.slice(scheme[0].length) || "/";
  const q = url.indexOf("?");
  const path = q < 0 ? url : url.slice(0, q);
  const query = q < 0 ? "" : url.slice(q + 1);
  const host = (hostHeader || "").split(":")[0].toLowerCase();

  // caddy on-demand tls ask endpoint (localhost only in practice:
  // caddy asks from 127.0.0.1, and the answer reveals nothing
  // beyond "this toy exists", which the public directory
  // already says).
  if (path === "/ask") {
    const ok = askOk(root, queryParam(query, "domain"));
    return reply(ok ? 200 : 404, ok ? "ok\n" : "no such toy\n", "text/plain");
  }

  if (host === BASE_HOST) {
    if (path === "/" || path === "/index.html") {
      return reply(200, directoryPage(listToys(root)),
        "text/html; charset=utf-8");
    }
    if (path === "/api/toys") {
      return reply(200, toysJson(listToys(root)), "application/json");
    }
    return reply(404, "not here. try /\n", "text/plain");
  }

  const suffix = "." + BASE_HOST;
  if (host.endsWith(suffix)) {
    const label = host.slice(0, -suffix.length);
    if (!label.includes(".")) {
      const target = resolveFile(root, label, path);
      if (target !== null) {
        let ctype = guessType(target) || "application/octet-stream";
        if (ctype.startsWith("text/") ||
            ctype === "application/javascript" ||
            ctype === "application/json") {
          ctype += "; charset=utf-8";
        }
        return reply(200, readFileSync(target), ctype);
      }
      if (toyDir(root, label) === null) {
        return reply(404, `no toy named ${label} in the toybox.\n`,
          "text/plain");
      }
    }
  }
  return reply(404, "not a toy host.\n", "text/plain");
}

export function makeServer(root) {
  return createServer((req, res) => {
    console.log(`${req.headers.host || "-"} ${req.method} ${req.url}`);
    let out;
    try {
      out = handle(root, req.method, req.url, req.headers.host);
    } catch (err) {
      console.error(err);
      out = { status: 500, body: Buffer.from("error\n"), ctype: "text/plain" };
    }
    const headers = {
      "Content-Type": out.ctype,
      "Content-Length": String(out.body.length),
    };
    if (!out.bare) {
      headers["X-Robots-Tag"] = "noindex, nofollow";
      headers["Cache-Control"] = out.ctype.startsWith("text/html")
        ? "no-cache, must-revalidate" : "no-cache";
    }
    res.writeHead(out.status, headers);
    res.end(req.method === "HEAD" ? undefined : out.body);
  });
}

if (import.meta.main) {
  const root = process.env.TOYS_ROOT || "/srv/toys-repo/toys";
  const port = parseInt(process.env.TOYS_HOST_PORT || "8016", 10);
  console.log(`toys-host on 127.0.0.1:${port}, root ${root}`);
  makeServer(root).listen(port, "127.0.0.1");
}
