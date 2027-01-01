// bun test tests/toys-host.test.js
// mirrors tests/test_toys_host.py plus http-level parity cases.
import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as th from "../toys-host.js";

let root;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "toys-test-"));
  mkdirSync(join(root, "hello", "assets"), { recursive: true });
  writeFileSync(join(root, "hello", "index.html"), "<h1>hello</h1>");
  writeFileSync(join(root, "hello", "assets", "app.js"), "console.log(1)");
  writeFileSync(join(root, "hello", "toy.json"), JSON.stringify(
    { title: "hello toy", description: "first", created: "2026-12-15" }));
  mkdirSync(join(root, "Bad_Name"));
  mkdirSync(join(root, "api")); // reserved label dir must stay invisible
  writeFileSync(join(root, "api", "index.html"), "reserved");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("ask", () => {
  test("approves real toy and base", () => {
    expect(th.askOk(root, "hello.toys.casuconsulto.click")).toBe(true);
    expect(th.askOk(root, "toys.casuconsulto.click")).toBe(true);
    expect(th.askOk(root, "HELLO.toys.casuconsulto.click.")).toBe(true);
  });
  test("refuses unknown reserved and nested", () => {
    expect(th.askOk(root, "nope.toys.casuconsulto.click")).toBe(false);
    expect(th.askOk(root, "api.toys.casuconsulto.click")).toBe(false);
    expect(th.askOk(root, "www.toys.casuconsulto.click")).toBe(false);
    expect(th.askOk(root, "a.hello.toys.casuconsulto.click")).toBe(false);
    expect(th.askOk(root, "hello.casuconsulto.click")).toBe(false);
    expect(th.askOk(root, "")).toBe(false);
    expect(th.askOk(root, null)).toBe(false);
  });
});

describe("list/directory", () => {
  test("reads meta and skips invalid+reserved", () => {
    const toys = th.listToys(root);
    expect(toys.map((t) => t.name)).toEqual(["hello"]);
    expect(toys[0].title).toBe("hello toy");
    expect(toys[0].url).toBe("https://hello.toys.casuconsulto.click/");
    expect(toys[0].files).toBe(3);
  });
  test("directory page links toys", () => {
    const page = th.directoryPage(th.listToys(root));
    expect(page).toContain("https://hello.toys.casuconsulto.click/");
    expect(page).toContain("hello toy");
  });
  test("json is python-dumps shaped", () => {
    const json = th.toysJson(th.listToys(root));
    expect(json).toStartWith('[{"name": "hello", "url": ');
  });
});

describe("resolveFile", () => {
  test("index asset and spa fallback", () => {
    expect(th.resolveFile(root, "hello", "/")).toEndWith("index.html");
    expect(th.resolveFile(root, "hello", "/assets/app.js"))
      .toEndWith("app.js");
    expect(th.resolveFile(root, "hello", "/some/route"))
      .toEndWith("index.html");
    expect(th.resolveFile(root, "hello", "/assets/"))
      .toBeNull(); // existing dir without index: no fallback
  });
  test("refuses traversal and missing assets", () => {
    expect(th.resolveFile(root, "hello", "/../toy.json")).toBeNull();
    expect(th.resolveFile(root, "hello", "/%2e%2e/toy.json")).toBeNull();
    expect(th.resolveFile(root, "hello", "/assets/../../toy.json"))
      .toBeNull();
    expect(th.resolveFile(root, "hello", "/missing.png")).toBeNull();
    expect(th.resolveFile(root, "nope", "/")).toBeNull();
    expect(th.resolveFile(root, "api", "/")).toBeNull();
  });
});

describe("handle", () => {
  const get = (url, host) => th.handle(root, "GET", url, host);
  test("ask route any host", () => {
    expect(get("/ask?domain=hello.toys.casuconsulto.click", "x").status)
      .toBe(200);
    expect(get("/ask?domain=nope.toys.casuconsulto.click", "x").status)
      .toBe(404);
    expect(get("/ask", "x").status).toBe(404);
  });
  test("apex routes", () => {
    expect(get("/", "toys.casuconsulto.click").status).toBe(200);
    expect(get("/index.html", "toys.casuconsulto.click").status).toBe(200);
    const api = get("/api/toys", "toys.casuconsulto.click");
    expect(api.status).toBe(200);
    expect(api.ctype).toBe("application/json");
    const nope = get("/nope", "toys.casuconsulto.click");
    expect(nope.status).toBe(404);
    expect(nope.body.toString()).toBe("not here. try /\n");
  });
  test("toy host routes and 404 flavors", () => {
    const ok = get("/", "hello.toys.casuconsulto.click");
    expect(ok.status).toBe(200);
    expect(ok.ctype).toBe("text/html; charset=utf-8");
    const js = get("/assets/app.js", "hello.toys.casuconsulto.click");
    expect(js.ctype).toBe("text/javascript; charset=utf-8");
    const missing = get("/", "nope.toys.casuconsulto.click");
    expect(missing.status).toBe(404);
    expect(missing.body.toString())
      .toBe("no toy named nope in the toybox.\n");
    const asset = get("/missing.png", "hello.toys.casuconsulto.click");
    expect(asset.body.toString()).toBe("not a toy host.\n");
    expect(get("/", "a.hello.toys.casuconsulto.click").body.toString())
      .toBe("not a toy host.\n");
    expect(get("/", "example.com").body.toString())
      .toBe("not a toy host.\n");
    expect(get("/", "api.toys.casuconsulto.click").body.toString())
      .toBe("no toy named api in the toybox.\n");
  });
  test("non-get/head is 501", () => {
    expect(th.handle(root, "POST", "/", "toys.casuconsulto.click").status)
      .toBe(501);
  });
});

describe("http server headers", () => {
  test("robots/cache/content-length, head has no body", async () => {
    const server = th.makeServer(root);
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`, {
        headers: { host: "toys.casuconsulto.click" },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      expect(res.headers.get("cache-control"))
        .toBe("no-cache, must-revalidate");
      const body = await res.text();
      expect(Number(res.headers.get("content-length")))
        .toBe(Buffer.byteLength(body));
      const head = await fetch(`http://127.0.0.1:${port}/api/toys`, {
        method: "HEAD", headers: { host: "toys.casuconsulto.click" },
      });
      expect(head.headers.get("cache-control")).toBe("no-cache");
      expect(await head.text()).toBe("");
    } finally {
      server.close();
    }
  });
});
