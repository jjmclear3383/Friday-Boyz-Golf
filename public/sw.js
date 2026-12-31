/* Home-screen app service worker. */
const params = new URL(self.location.href).searchParams;
const PREFIX = "fbg-pwa-";
const VERSION = params.get("v") || "1";
const CACHE = PREFIX + VERSION;
const DATA_CACHE = PREFIX + "data-" + VERSION;
const SUPABASE_ORIGIN = params.get("supabase") || "";

function isStatic(url) {
  return url.origin === self.location.origin && url.pathname.startsWith("/_next/static/");
}

async function put(cacheName, key, response) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(key, response);
    if (cacheName === DATA_CACHE) {
      const keys = await cache.keys();
      for (const old of keys.slice(0, Math.max(0, keys.length - 150))) await cache.delete(old);
    }
  } catch {
    // Storage can be full or unavailable; networking still works.
  }
}

async function cacheShell(response) {
  if (!response || !response.ok || response.type === "opaque") return;
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) return;
  const html = await response.clone().text();
  await put(CACHE, "/", response);
  const cache = await caches.open(CACHE);
  const assets = new Set();
  const pattern = /\/_next\/static\/[^"'\\\s<>]+?\.(?:js|css|woff2|woff)(?:\?[^"'\\\s<>]*)?/g;
  for (const match of html.matchAll(pattern)) {
    const asset = match[0].replace(/&amp;/g, "&");
    assets.add(new URL(asset, self.location.origin).href);
  }
  await Promise.all([...assets].map(async (asset) => {
    try {
      if (await cache.match(asset)) return;
      const res = await fetch(asset);
      if (res.ok) {
        await cache.put(asset, res.clone());
        if ((res.headers.get("content-type") || "").includes("text/css")) {
          const css = await res.text();
          const fonts = css.matchAll(/url\(["']?([^"')]+)["']?\)/g);
          await Promise.all([...fonts].map(async (font) => {
            const fontUrl = new URL(font[1], asset);
            if (!isStatic(fontUrl) || await cache.match(fontUrl.href)) return;
            const fontRes = await fetch(fontUrl.href);
            if (fontRes.ok) await cache.put(fontUrl.href, fontRes);
          }));
        }
      }
    } catch {
      // Other assets can still be cached.
    }
  }));
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const response = await fetch("/", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not cache the app.");
    await cacheShell(response);
    const cache = await caches.open(CACHE);
    await cache.addAll(["/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png", "/manifest.webmanifest"]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE && key !== DATA_CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
  }
  if (event.data && event.data.type === "CACHE_LOADED_ASSETS" && Array.isArray(event.data.urls)) {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(event.data.urls.slice(0, 300).map(async (value) => {
        try {
          const url = new URL(value);
          if (!isStatic(url) || await cache.match(url.href)) return;
          const response = await fetch(url.href);
          if (response.ok) await cache.put(url.href, response);
        } catch {
          // Ignore assets that cannot be cached.
        }
      }));
    })());
  }
});

async function clearData() {
  try {
    await caches.delete(DATA_CACHE);
  } catch {
    // Ignore unavailable cache storage.
  }
}

let dataGeneration = 0;

async function networkFirst(request, cacheName, cacheable = true) {
  const generation = dataGeneration;
  try {
    const response = await fetch(request, cacheName === DATA_CACHE ? { cache: "no-store" } : {});
    const control = response.headers.get("cache-control") || "";
    if (cacheable && response.ok && response.type !== "opaque" &&
        !(cacheName === DATA_CACHE && /no-store/i.test(control))) {
      if (cacheName !== DATA_CACHE || generation === dataGeneration) {
        await put(cacheName, request.url, response.clone());
      }
    }
    return response;
  } catch (error) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request.url);
    if (cached) return cached;
    throw error;
  }
}

async function navigation(event) {
  try {
    // Keep the original invitation URL and always try the network for a new deployment.
    const response = await fetch(event.request, { cache: "no-store" });
    if (response.ok) {
      event.waitUntil(cacheShell(response.clone()).catch(() => undefined));
    }
    return response;
  } catch {
    const cache = await caches.open(CACHE);
    const cached = await cache.match("/");
    if (cached) return cached;
    return new Response("You are offline. Connect to the internet and try again.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const supabase = url.hostname.endsWith(".supabase.co") ||
    (SUPABASE_ORIGIN && url.origin === SUPABASE_ORIGIN);
  const api = supabase || (sameOrigin && url.pathname.startsWith("/api/"));

  // Writes always go directly to the network and are never stored.
  if (request.method !== "GET") {
    if (api) {
      event.respondWith((async () => {
        dataGeneration++;
        await clearData();
        try {
          return await fetch(request);
        } finally {
          dataGeneration++;
          await clearData();
        }
      })());
    }
    return;
  }

  if (api) {
    if (supabase && (!url.pathname.startsWith("/rest/v1/") || url.pathname.startsWith("/rest/v1/rpc/"))) {
      return;
    }
    event.respondWith(networkFirst(request, DATA_CACHE));
    return;
  }

  if (!sameOrigin) return;

  if (request.mode === "navigate") {
    if (url.pathname === "/") event.respondWith(navigation(event));
    return;
  }

  if (isStatic(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request.url);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await put(CACHE, request.url, response.clone());
      return response;
    })());
    return;
  }

  if (url.pathname.startsWith("/icons/") || url.pathname === "/favicon.ico" || url.pathname === "/manifest.webmanifest") {
    event.respondWith(networkFirst(request, CACHE));
  }
});
