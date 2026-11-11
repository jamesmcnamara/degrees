import { expect, test } from "bun:test";
import { Graph } from "./graph";
import {
  addConnection,
  backPanel,
  createGame,
  discoveries,
  focusPanel,
  hints,
  importDiscoveries,
  panelForNode,
  parseGame,
  reachable,
  removeConnection,
  renameInGame,
  type Game,
} from "./game";
import { entityKey, type EntityRef } from "./types";
import {
  getGameSnapshot,
  persistGame,
  saveGame,
  updateGame,
} from "./gameStore";
import { saveDiscoveries } from "./store";

const actor = (game: Game, name: string): EntityRef => ({
  kind: "actor",
  id: game.graph.findByName("actor", name)!,
});
const serialize = (game: Game) => JSON.stringify({ version: 1, ...game });

test("a game starts with two distinct, empty movies", () => {
  const game = createGame(" Heat ", "Alien");
  expect(Object.values(game.graph.movies).map((movie) => movie.name)).toEqual([
    "Heat",
    "Alien",
  ]);
  expect(game.graph.appearances).toEqual([]);
  expect(game.graph.actors).toEqual({});
  expect(() => createGame(" ", "Alien")).toThrow("both movie");
  expect(() => createGame("Heat", " heat ")).toThrow("different");
  expect(createGame("Heat", "Heat (1995)").end).toBeDefined();
});

test("edits are independent snapshots and preserve the from-movie shortcut", () => {
  const original = createGame("Heat", "Alien");
  const next = addConnection(
    original,
    original.panels[0],
    "Someone from Alien",
  );
  expect(original.graph.actors).toEqual({});
  expect(next.graph.appearances).toHaveLength(2);
  expect(next.panels).toEqual(original.panels);
  expect(next.hasWon).toBe(true);
  expect(next.view).toBe("graph");
});

test("only the first connection changes the view, including after reload and reconnection", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[0], "Alice");
  game = addConnection(game, game.panels[1], "Alice");
  const alice = actor(game, "Alice");
  game = focusPanel(parseGame(serialize(game)), 0, alice);
  game = removeConnection(game, game.panels[1], alice.id);
  expect(game.graph.shortestPath(game.start, game.end)).toBeNull();
  game = addConnection(game, game.panels[1], "Alice");
  expect(game.hasWon).toBe(true);
  expect(game.view).toBe("build");
});

test("connections longer than six degrees win", () => {
  let game = createGame("Start", "End");
  let movie: EntityRef = game.panels[0];
  for (let i = 0; i < 7; i++) {
    game = addConnection(game, movie, `Actor ${i}`);
    const next = i === 6 ? "End" : `Movie ${i}`;
    game = addConnection(game, actor(game, `Actor ${i}`), next);
    movie = { kind: "movie", id: game.graph.findByName("movie", next)! };
  }
  expect(game.hasWon).toBe(true);
  expect(game.graph.shortestPath(game.start, game.end)?.actors).toHaveLength(7);
});

test("graph clicks target their connected side, then left after meeting; orphans use left", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[1], "Alice");
  const alice = actor(game, "Alice");
  expect(panelForNode(game, game.panels[0])).toBe(0);
  expect(panelForNode(game, alice)).toBe(1);
  expect(reachable(game.graph, game.end).has(entityKey(alice))).toBe(true);
  game = removeConnection(game, game.panels[1], alice.id);
  expect(game.graph.actors[alice.id]).toBeDefined();
  expect(panelForNode(game, alice)).toBe(0);
  game = addConnection(game, game.panels[1], "Alice");
  game = addConnection(game, game.panels[0], "Alice");
  expect(panelForNode(game, game.panels[1])).toBe(0);
});

test("following a connection changes only that panel", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[1], "Alice");
  const next = focusPanel(game, 1, actor(game, "Alice"));
  expect(next.panels[0]).toEqual(game.panels[0]);
  expect(next.panels[1]).toEqual(actor(game, "Alice"));
});

test("each panel keeps an independent back stack without changing earlier snapshots", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[0], "Alice");
  game = addConnection(game, actor(game, "Alice"), "C");
  game = addConnection(game, game.panels[1], "Bob");
  const root = game.panels[0];
  game = focusPanel(game, 0, actor(game, "Alice"));
  game = focusPanel(game, 0, {
    kind: "movie",
    id: game.graph.findByName("movie", "C")!,
  });
  game = focusPanel(game, 1, actor(game, "Bob"));
  const original = serialize(game);
  const previous = backPanel(game, 0);
  expect(previous.panels[0]).toEqual(actor(game, "Alice"));
  expect(previous.history[0]).toEqual([root]);
  expect(previous.panels[1]).toEqual(game.panels[1]);
  expect(previous.history[1]).toEqual(game.history[1]);
  const first = backPanel(previous, 0);
  expect(first.panels[0]).toEqual(root);
  expect(first.history[0]).toEqual([]);
  expect(backPanel(first, 0)).toBe(first);
  expect(serialize(game)).toBe(original);
});

test("reopening the current card does not add a back step, but revisits do", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[0], "Alice");
  const root = game.panels[0];
  expect(focusPanel(game, 0, root).history[0]).toEqual([]);
  game = focusPanel(game, 0, actor(game, "Alice"));
  game = focusPanel(game, 0, root);
  expect(game.history[0]).toEqual([root, actor(game, "Alice")]);
  expect(focusPanel(game, 0, root).history[0]).toEqual(game.history[0]);
  expect(backPanel(game, 0).panels[0]).toEqual(actor(game, "Alice"));
});

test("graph jumps and navigation after going back use the same panel stack", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[1], "Alice");
  game = addConnection(game, game.panels[1], "Bob");
  const root = game.panels[1];
  const alice = actor(game, "Alice");
  game = focusPanel(game, panelForNode(game, alice), alice);
  game = backPanel(game, 1);
  game = focusPanel(game, 1, actor(game, "Bob"));
  expect(game.history[1]).toEqual([root]);
  expect(game.history[0]).toEqual([]);
  expect(backPanel(game, 1).panels[1]).toEqual(root);
});

test("merges remap both histories and skip consecutive duplicate cards", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[0], "Alice");
  game = addConnection(game, game.panels[0], "Alias");
  const start = game.panels[0];
  const end = game.panels[1];
  const alias = actor(game, "Alias");
  game = focusPanel(game, 0, actor(game, "Alice"));
  game = focusPanel(game, 0, alias);
  game = focusPanel(game, 1, alias);
  game = focusPanel(game, 1, end);
  game = renameInGame(game, alias, "Alice");
  expect(game.history[0]).toEqual([start]);
  expect(backPanel(game, 0).panels[0]).toEqual(start);
  expect(backPanel(game, 1).panels[1]).toEqual(actor(game, "Alice"));
  expect(game.history.flat().some((ref) => ref.id === alias.id)).toBe(false);
});

test("back stacks survive saving and old saves load without fabricated history", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[0], "Alice");
  game = focusPanel(game, 0, actor(game, "Alice"));
  const restored = parseGame(serialize({ ...game, view: "graph" }));
  expect(restored.history).toEqual(game.history);
  expect(backPanel(restored, 0).panels[0].id).toBe(game.start);
  expect(backPanel(restored, 0).view).toBe("build");
  const { history, ...legacy } = game;
  const oldSave = parseGame(JSON.stringify({ version: 1, ...legacy }));
  expect(oldSave.history).toEqual([[], []]);
  expect(oldSave.panels).toEqual(game.panels);
});

test("malformed histories and references to missing entries are rejected", () => {
  const game = createGame("A", "B");
  for (const history of [
    null,
    [],
    [[], [], []],
    ["bad", []],
    [[{ kind: "movie", id: "missing" }], []],
  ]) {
    expect(() =>
      parseGame(JSON.stringify({ version: 1, ...game, history })),
    ).toThrow("navigation history");
  }
});

test("renaming merges connections and selections, deduplicates links, and can win", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[0], "Tom Hank");
  game = addConnection(game, game.panels[1], "Tom Hanks");
  game = addConnection(game, game.panels[0], "Tom Hanks");
  game = focusPanel(game, 0, actor(game, "Tom Hank"));
  game = focusPanel(game, 1, actor(game, "Tom Hank"));
  const next = renameInGame(game, game.panels[0], " Tom Hanks ");
  expect(Object.values(next.graph.actors)).toHaveLength(1);
  expect(next.graph.appearances).toHaveLength(2);
  expect(next.panels[0]).toEqual(actor(next, "Tom Hanks"));
  expect(next.panels[1]).toEqual(next.panels[0]);
  expect(next.hasWon).toBe(true);
  expect(game.graph.actors[game.panels[0].id]).toBeDefined();

  let separate = createGame("A", "B");
  separate = addConnection(separate, separate.panels[0], "Tom Hank");
  separate = addConnection(separate, separate.panels[1], "Tom Hanks");
  expect(
    renameInGame(separate, actor(separate, "Tom Hank"), "Tom Hanks").hasWon,
  ).toBe(true);
});

test("movie merges preserve endpoint IDs and cannot collapse the endpoints", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[0], "Alice");
  game = addConnection(game, actor(game, "Alice"), "Extra");
  const extra = game.graph.findByName("movie", "Extra")!;
  game = focusPanel(game, 1, { kind: "movie", id: extra });
  const next = renameInGame(game, game.panels[0], "Extra");
  expect(next.graph.movies[next.start]?.name).toBe("Extra");
  expect(next.graph.movies[extra]).toBeUndefined();
  expect(next.panels[1].id).toBe(next.start);
  expect(() =>
    renameInGame(next, { kind: "movie", id: next.start }, " B "),
  ).toThrow("distinct");
  expect(() => renameInGame(game, game.panels[0], " ")).toThrow("empty");
});

test("hints match names and kind only, union duplicates, and exclude game links", () => {
  const library = new Graph();
  const heat = library.upsert("movie", "Heat");
  const duplicate = library.upsert("movie", "Different title");
  library.rename("movie", duplicate, " HEAT ");
  ["Alice", "Bob", "Carol"].forEach((name, i) => {
    library.link(i === 2 ? duplicate : heat, library.upsert("actor", name));
  });
  library.setActorNotes(library.findByName("actor", "Alice")!, "Heat");
  let game = createGame(" heat ", "Alien");
  expect(hints(library, game.graph, game.panels[0])).toEqual([
    "Alice",
    "Bob",
    "Carol",
  ]);
  game = addConnection(game, game.panels[0], "ALICE");
  expect(hints(library, game.graph, game.panels[0])).toEqual(["Bob", "Carol"]);
  expect(hints(library, game.graph, game.panels[1])).toEqual([]);
  expect(hints(library, game.graph, actor(game, "ALICE"))).toEqual([]);
  const typo = renameInGame(game, game.panels[0], "Heet");
  expect(hints(library, typo.graph, typo.panels[0])).toEqual([]);
});

test("hints are not limited to the autocomplete's eight entries", () => {
  const library = new Graph();
  const movie = library.upsert("movie", "A");
  Array.from({ length: 12 }, (_, i) =>
    library.link(movie, library.upsert("actor", `Actor ${i}`)),
  );
  const game = createGame("A", "B");
  expect(hints(library, game.graph, game.panels[0])).toHaveLength(12);
});

test("discovery imports are selected, idempotent, and preserve library metadata", () => {
  const library = new Graph();
  const movie = library.upsert("movie", "A");
  const alice = library.upsert("actor", "Alice");
  library.setDiaryEntry(movie, "2026-01-01", "Keep diary");
  library.setActorNotes(alice, "Keep notes");
  let game = createGame("a", "B");
  game = addConnection(game, game.panels[0], "Alice");
  game = addConnection(game, game.panels[1], "Bob");
  const missing = discoveries(game.graph, library);
  expect(missing).toHaveLength(2);
  const next = importDiscoveries(
    library,
    missing.filter((item) => item.actor === "Alice"),
  );
  expect(next.movies[movie]?.diary).toEqual(library.movies[movie]?.diary);
  expect(next.actors[alice]?.notes).toBe("Keep notes");
  expect(next.appearances).toEqual([{ movieId: movie, actorId: alice }]);
  expect(library.appearances).toEqual([]);
  expect(discoveries(game.graph, next)).toHaveLength(1);
  const all = importDiscoveries(next, discoveries(game.graph, next));
  expect(importDiscoveries(all, missing).stringify()).toBe(all.stringify());
  expect(discoveries(game.graph, all)).toEqual([]);
});

test("selected import does not infer unchecked appearances from actor names", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[0], "Someone from B");
  const selected = discoveries(game.graph, new Graph()).filter(
    (item) => item.movie === "A",
  );
  const imported = importDiscoveries(new Graph(), selected);
  expect(Object.values(imported.movies).map((movie) => movie.name)).toEqual([
    "A",
  ]);
  expect(imported.appearances).toHaveLength(1);
});

test("saved games restore focus, view, graph, and first-win state", () => {
  let game = createGame("A", "B");
  game = addConnection(game, game.panels[0], "Someone from B");
  game = focusPanel(game, 1, actor(game, "Someone from B"));
  const restored = parseGame(serialize(game));
  expect(serialize(restored)).toBe(serialize(game));
  expect(restored.graph).toBeInstanceOf(Graph);
});

test("malformed games, dangling links and duplicate names are rejected", () => {
  const game = createGame("A", "B");
  expect(() => parseGame("{")).toThrow();
  expect(() => parseGame("{}")).toThrow("unreadable");
  expect(() => parseGame(JSON.stringify({ version: 2, ...game }))).toThrow();
  expect(() => parseGame(serialize({ ...game, end: game.start }))).toThrow();
  expect(() =>
    parseGame(
      serialize({
        ...game,
        panels: [{ kind: "actor", id: "missing" }, game.panels[1]],
      }),
    ),
  ).toThrow("missing");
  const broken = game.graph.clone();
  broken.link(game.start, "missing");
  expect(() => parseGame(serialize({ ...game, graph: broken }))).toThrow();
  const duplicate = game.graph.clone();
  duplicate.rename("movie", game.end, " a ");
  expect(() => parseGame(serialize({ ...game, graph: duplicate }))).toThrow();
});

test("failed persistence does not publish an unsaved game", () => {
  const game = createGame("A", "B");
  expect(() =>
    persistGame(game, {
      setItem: () => {
        throw new Error("Quota");
      },
    }),
  ).toThrow("Could not save");
  const originalStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  const before = getGameSnapshot();
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        setItem: () => {
          throw new Error("Quota");
        },
      },
    });

    expect(() => saveGame(game)).toThrow("Could not save");
    expect(getGameSnapshot()).toBe(before);
  } finally {
    if (originalStorage)
      Object.defineProperty(globalThis, "localStorage", originalStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("saved-game validation rejects inherited IDs and malformed metadata", () => {
  const game = createGame("A", "B");
  expect(() => parseGame(serialize({ ...game, start: "toString" }))).toThrow();
  expect(() =>
    parseGame(
      serialize({
        ...game,
        panels: [{ kind: "actor", id: "constructor" }, game.panels[1]],
      }),
    ),
  ).toThrow();
  const raw = JSON.parse(serialize(game));
  raw.graph.actors.actor = { id: "actor", name: "Alice", notes: 12 };
  expect(() => parseGame(JSON.stringify(raw))).toThrow();
});

test("a failed library import does not publish partial discoveries", () => {
  const originalStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  let saved = "";
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        setItem: () => {
          throw new Error("Quota");
        },
      },
    });
    expect(() =>
      saveDiscoveries([
        { key: "test", movie: "Unsaved film", actor: "Unsaved actor" },
      ]),
    ).toThrow("Quota");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        setItem: (_key: string, value: string) => {
          saved = value;
        },
      },
    });
    saveDiscoveries([]);
    expect(JSON.parse(saved).appearances).toEqual([]);
    expect(JSON.parse(saved).movies).toEqual({});
    expect(JSON.parse(saved).actors).toEqual({});
  } finally {
    if (originalStorage)
      Object.defineProperty(globalThis, "localStorage", originalStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("game updates report only the first win", () => {
  const originalStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { setItem: () => {} },
    });
    saveGame(createGame("A", "B"));
    const add = (panel: 0 | 1, name: string) =>
      updateGame((game) => addConnection(game, game.panels[panel], name))
        .firstWin;
    expect(add(0, "Alice")).toBe(false);
    expect(add(1, "Alice")).toBe(true);
    expect(add(1, "Bob")).toBe(false);
  } finally {
    if (originalStorage)
      Object.defineProperty(globalThis, "localStorage", originalStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
