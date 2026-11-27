import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";

const source = await Bun.file(new URL("./sw.js", import.meta.url)).text();
const origin = "https://phone.local:3001";
const href = (k: string | { url: string }) =>
  new URL(typeof k === "string" ? k : k.url, origin).href;

type Server = (url: string) => string | undefined | "hang";

/** Load the service worker against in-memory caches and a fake server. */
function worker(initial: Record<string, Record<string, string>>, server: Server) {
  const store = new Map(
    Object.entries(initial).map(([name, entries]) => [
      name,
      new Map(Object.entries(entries).map(([k, v]) => [href(k), new Response(v)])),
    ]),
  );
  const open = async (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const entries = store.get(name)!;
    return {
      match: async (k: string | { url: string }) => entries.get(href(k))?.clone(),
      put: async (k: string | { url: string }, r: Response) => {
        entries.set(href(k), r);
      },
      keys: async () => [...entries.keys()].map((url) => ({ url })),
    };
  };
  const handlers = new Map<string, (event: unknown) => void>();
  let skipWaitingCalls = 0;
  runInNewContext(source, {
    self: {
      location: { origin },
      addEventListener: (type: string, fn: (event: unknown) => void) =>
        handlers.set(type, fn),
      skipWaiting: () => {
        skipWaitingCalls += 1;
      },
    },
    caches: {
      open,
      keys: async () => [...store.keys()],
      delete: async (name: string) => store.delete(name),
    },
    fetch: (request: { url: string }, { signal }: { signal: AbortSignal }) => {
      const body = server(request.url);
      if (body === "hang") {
        return new Promise((_, reject) =>
          signal.addEventListener("abort", () => reject(new Error("aborted"))),
        );
      }
      return Promise.resolve(
        body === undefined ? new Response("", { status: 404 }) : new Response(body),
      );
    },
    URL,
    Request,
    Response,
    AbortController,
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms).unref(),
    clearTimeout,
  });

  const pending: Promise<unknown>[] = [];
  const get = async (path: string, mode = "cors") => {
    let response: Promise<Response> | undefined;
    handlers.get("fetch")!({
      request: { url: origin + path, method: "GET", mode },
      respondWith: (r: Promise<Response>) => (response = r),
      waitUntil: (p: Promise<unknown>) => pending.push(p),
    });
    return (await response!).text();
  };
  const settle = () => Promise.all(pending.splice(0));
  const install = () =>
    handlers.get("install")!({
      waitUntil: (p: Promise<unknown>) => pending.push(p),
    });
  return {
    get,
    install,
    settle,
    store,
    get skipWaitingCalls() {
      return skipWaitingCalls;
    },
  };
}

const currentVersion = {
  "six-degrees-previous": { "/": "old shell", "/app.js": "old js" },
  "six-degrees-meta": { "/current": "six-degrees-previous" },
};
const newServer =
  (overrides: Record<string, string | undefined> = {}): Server =>
  (url) => {
    const files: Record<string, string | undefined> = {
      "/": '<script src="/app.js"></script>',
      "/app.js": "new js",
      "/manifest.json": "{}",
      "/icon.svg": "svg",
      "/icon-192.png": "png",
      "/icon-512.png": "png",
      ...overrides,
    };
    return files[new URL(url).pathname];
  };

test("serves the cached version without waiting on an unresponsive server", async () => {
  const { get } = worker(currentVersion, () => "hang");
  expect(await get("/movie/local-id", "navigate")).toBe("old shell");
  expect(await get("/app.js")).toBe("old js");
});

test("a complete update is used from the next launch", async () => {
  const { get, settle, store } = worker(currentVersion, newServer());
  expect(await get("/", "navigate")).toBe("old shell");
  await settle();

  expect(await get("/", "navigate")).toBe('<script src="/app.js"></script>');
  expect(await get("/app.js")).toBe("new js");
  expect(store.has("six-degrees-previous")).toBe(false);
});

test("an incomplete update keeps the current version", async () => {
  const { get, settle, store } = worker(
    currentVersion,
    newServer({ "/app.js": undefined }),
  );
  await get("/", "navigate");
  await settle();

  expect(await get("/", "navigate")).toBe("old shell");
  expect(await get("/app.js")).toBe("old js");
  expect([...store.keys()].sort()).toEqual([
    "six-degrees-meta",
    "six-degrees-previous",
  ]);
});

test("a first install fails without a complete app version", async () => {
  const state = worker({}, newServer({ "/app.js": undefined }));
  state.install();

  await expect(state.settle()).rejects.toThrow("Initial app cache is unavailable");
  expect(state.skipWaitingCalls).toBe(0);
  expect([...state.store.keys()]).toEqual(["six-degrees-meta"]);
});
