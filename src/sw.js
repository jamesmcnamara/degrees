/**
 * Offline-first app-shell service worker.
 *
 * The app is expected to run without its server almost all the time, so every
 * page load is served straight from cache and never waits on the network.
 *
 * Updates are built in the background into a fresh, versioned cache: the shell
 * ("/"), the static PWA files, and the bundles the shell references must all
 * download before the new version becomes current. A partial download is
 * thrown away, so the cache never mixes HTML from one build with scripts from
 * another (Bun's dev bundles can keep their URL while their contents change).
 * A finished update is used from the next launch onward.
 *
 * Network reads are time-boxed. A dead-but-routable server (e.g. the LAN dev
 * machine is asleep) drops packets rather than refusing the connection, so
 * `fetch` would otherwise hang.
 */

const PREFIX = "six-degrees-";
const META = "six-degrees-meta";
const NETWORK_TIMEOUT_MS = 5000;
const STATIC = ["/manifest.json", "/icon.svg", "/icon-192.png", "/icon-512.png"];

const absolute = (url) => new URL(url, self.location.origin).href;
const SHELL = absolute("/");

/** Fetch that rejects once `ms` elapses, aborting the in-flight request. */
const fetchWithTimeout = (request, ms = NETWORK_TIMEOUT_MS) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(request, { signal: controller.signal }).finally(() =>
    clearTimeout(timer),
  );
};

/** Fetch a fresh copy of `url`, rejecting on network errors and non-2xx. */
const fetchFresh = async (url, cache = "reload") => {
  const res = await fetchWithTimeout(new Request(absolute(url), { cache }));
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res;
};

/** Find bundle URLs referenced in an HTML document. */
const assetUrlsFrom = (html) =>
  [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((u) => /\.(?:js|css)(?:\?|$)/.test(u))
    .map(absolute);

const currentName = async () => {
  const pointer = await (await caches.open(META)).match("/current");
  return pointer?.text();
};

const currentCache = async () => {
  const name = await currentName();
  return name ? caches.open(name) : undefined;
};

const deleteAllExcept = async (keep) => {
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((k) => k.startsWith(PREFIX) && k !== keep && k !== META)
      .map((k) => caches.delete(k)),
  );
};

/** Download a complete new version and make it current; never throws. */
const buildVersion = async () => {
  const name = PREFIX + Date.now();
  try {
    const shell = await fetchFresh("/");
    const required = [
      ...new Set([...STATIC.map(absolute), ...assetUrlsFrom(await shell.clone().text())]),
    ];
    const responses = await Promise.all(required.map((u) => fetchFresh(u)));

    // Carry over anything else the old version picked up at runtime (fonts,
    // lazy chunks). These are best-effort: assets that no longer exist are
    // simply dropped.
    const known = new Set([SHELL, ...required]);
    const previous = await currentCache();
    const extras = previous
      ? (await previous.keys()).map((r) => r.url).filter((u) => !known.has(u))
      : [];
    const optional = (
      await Promise.all(
        extras.map((u) => fetchFresh(u).then((res) => [u, res], () => null)),
      )
    ).filter(Boolean);

    const cache = await caches.open(name);
    await Promise.all([
      ...required.map((u, i) => cache.put(u, responses[i])),
      ...optional.map(([u, res]) => cache.put(u, res)),
    ]);
    await cache.put(SHELL, shell);
    await (await caches.open(META)).put("/current", new Response(name));
  } catch {
    await caches.delete(name);
    return;
  }

  await deleteAllExcept(name).catch(() => {});
};

let updating;
/** Start a background update, sharing one in flight. */
const update = () =>
  (updating ??= buildVersion().finally(() => {
    updating = undefined;
  }));

self.addEventListener("install", (event) => {
  event.waitUntil(
    update().then(async () => {
      if (!(await currentName())) throw new Error("Initial app cache is unavailable");
      await self.skipWaiting();
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  const data = event.data;
  // Sent after a hot update: the running page is newer than the cached shell.
  if (data?.type === "refresh-shell") {
    event.waitUntil(update());
    return;
  }
  // The page lists what it loaded so anything the shell scan missed gets
  // cached. Only gaps are filled, so the current version stays consistent.
  if (data?.type !== "cache-urls" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    (async () => {
      const cache = await currentCache();
      if (!cache) return;
      await Promise.all(
        data.urls.map(async (u) => {
          if (await cache.match(u)) return;
          try {
            await cache.put(u, await fetchFresh(u, "no-cache"));
          } catch {
            /* best-effort */
          }
        }),
      );
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const navigation = request.mode === "navigate";
  if (navigation) event.waitUntil(update());

  event.respondWith(
    (async () => {
      const cache = await currentCache();
      const cached = await cache?.match(navigation ? SHELL : request);
      if (cached) return cached;
      try {
        const response = await fetchWithTimeout(request);
        if (response.ok && !navigation && cache) {
          event.waitUntil(cache.put(request, response.clone()));
        }
        return response;
      } catch {
        return Response.error();
      }
    })(),
  );
});
