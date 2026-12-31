import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(root, "public/sw.js"), "utf8");

function setup() {
  const stores = new Map();
  const handlers = {};
  let offline = false;
  let sequence = 0;
  const calls = [];
  const keyOf = (key) => new URL(typeof key === "string" ? key : key.url, "https://press.test").href;
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const map = stores.get(name);
      const cache = {
        async put(key, response) { map.set(keyOf(key), response.clone()); },
        async match(key) { return map.get(keyOf(key))?.clone(); },
        async keys() { return [...map.keys()].map((url) => new Request(url)); },
        async delete(key) { return map.delete(keyOf(key)); },
        async addAll(keys) {
          for (const key of keys) await cache.put(key, await fetcher(key));
        },
      };
      return cache;
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
  };
  async function fetcher(input, options = {}) {
    const url = keyOf(input);
    const method = options.method || input.method || "GET";
    calls.push({ url, method });
    if (offline) throw new TypeError("offline");
    if (url === "https://press.test/") {
      return new Response('<html><script src="/_next/static/app.js"><\/script></html>', {
        headers: { "content-type": "text/html" },
      });
    }
    return new Response(JSON.stringify({ value: ++sequence }), {
      headers: { "content-type": url.endsWith(".js") ? "text/javascript" : "application/json" },
    });
  }
  let skipped = false, claimed = false;
  const self = {
    location: { href: "https://press.test/sw.js?v=test", origin: "https://press.test" },
    addEventListener(name, handler) { handlers[name] = handler; },
    async skipWaiting() { skipped = true; },
    clients: { async claim() { claimed = true; } },
  };
  vm.runInNewContext(source, { self, caches, fetch: fetcher, URL, Response, Set, Promise, Math });
  async function lifecycle(name) {
    let promise;
    handlers[name]({ waitUntil(p) { promise = p; } });
    await promise;
  }
  async function request(url, method = "GET", navigate = false) {
    const req = new Request(keyOf(url), { method, ...(method === "GET" ? {} : { body: "{}" }) });
    if (navigate) Object.defineProperty(req, "mode", { value: "navigate" });
    let promise;
    const pending = [];
    handlers.fetch({
      request: req,
      respondWith(p) { promise = Promise.resolve(p); },
      waitUntil(p) { pending.push(p); },
    });
    if (!promise) return { intercepted: false };
    const response = await promise;
    await Promise.all(pending);
    return { intercepted: true, response };
  }
  return {
    lifecycle, request, stores, calls,
    setOffline(value) { offline = value; },
    activated: () => skipped && claimed,
  };
}

{
  const sw = setup();
  sw.stores.set("fbg-pwa-old", new Map());
  sw.stores.set("unrelated", new Map());
  await sw.lifecycle("install");
  await sw.lifecycle("activate");
  assert.equal(sw.activated(), true);
  assert.equal(sw.stores.has("fbg-pwa-old"), false);
  assert.equal(sw.stores.has("unrelated"), true);

  const before = sw.calls.length;
  await sw.request("/?code=ABC123", "GET", true);
  assert.ok(sw.calls.slice(before).some((c) => c.url === "https://press.test/?code=ABC123"));

  sw.setOffline(true);
  const offline = await sw.request("/?code=ABC123", "GET", true);
  assert.match(await offline.response.text(), /_next\/static\/app.js/);
  assert.equal((await sw.request("/_next/static/app.js")).response.ok, true);
  assert.equal((await sw.request("/unknown", "GET", true)).intercepted, false);
  console.log("ok - network-first navigation, offline shell, and service worker updates");
}

{
  const sw = setup();
  const read = "https://example.supabase.co/rest/v1/trips?select=*";
  const first = await (await sw.request(read)).response.json();
  const second = await (await sw.request(read)).response.json();
  assert.notEqual(first.value, second.value);

  sw.setOffline(true);
  assert.deepEqual(await (await sw.request(read)).response.json(), second);
  for (const method of ["POST", "PATCH", "PUT", "DELETE"]) {
    await assert.rejects(sw.request(read, method));
  }
  sw.setOffline(false);
  await sw.request(read);
  const cached = () => [...sw.stores.values()].flatMap((m) => [...m.entries()]);
  assert.ok(cached().some(([url]) => url === read));
  await sw.request(read, "POST");
  assert.equal(cached().some(([url]) => url.startsWith("https://example.supabase.co")), false);
  assert.equal((await sw.request("https://example.supabase.co/auth/v1/user")).intercepted, false);
  console.log("ok - Supabase reads are network-first and writes clear cached reads");
}
let passed = 2;

{
  const branding = JSON.parse(fs.readFileSync(path.join(root, "src/lib/branding.json"), "utf8"));
  assert.equal(branding.name, "Press");
  assert.equal(branding.shortName, "Press");
  const icons = {
    "public/icons/icon-192.png": [192, 192],
    "public/icons/icon-512.png": [512, 512],
    "public/icons/icon-maskable-512.png": [512, 512],
    "public/icons/apple-touch-icon.png": [180, 180],
  };
  for (const d of branding.iosSplash) {
    const w = d.width * d.ratio, h = d.height * d.ratio;
    icons["public/splash/iphone-" + w + "x" + h + ".png"] = [w, h];
  }
  for (const [file, [w, h]] of Object.entries(icons)) {
    const data = fs.readFileSync(path.join(root, file));
    assert.equal(data.subarray(1, 4).toString(), "PNG");
    assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], [w, h], file);
  }
  const ico = fs.readFileSync(path.join(root, "src/app/favicon.ico"));
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 3);
  console.log("ok - branding and icon dimensions");
  passed++;
}
console.log(passed + " PWA tests passed");
