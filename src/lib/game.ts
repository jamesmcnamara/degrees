import { map } from "shades";
import { Graph, normalizeName } from "./graph";
import {
  entityKey,
  otherKind,
  type Entity,
  type EntityRef,
  type GraphData,
  type Id,
} from "./types";

export type Panel = 0 | 1;
export type GameView = "build" | "graph";

export interface Game {
  graph: Graph;
  start: Id;
  end: Id;
  panels: [EntityRef, EntityRef];
  history: [EntityRef[], EntityRef[]];
  view: GameView;
  hasWon: boolean;
}

export type GameEdit = (game: Game) => Game;

export interface Discovery {
  key: string;
  movie: string;
  actor: string;
}

export const entityName = (graph: Graph, { kind, id }: EntityRef) =>
  (kind === "movie" ? graph.movies : graph.actors)[id]?.name ?? "";

export const gameTitle = ({ graph, start, end }: Game) =>
  `${graph.movies[start]?.name} to ${graph.movies[end]?.name}`;

export function createGame(startName: string, endName: string): Game {
  if (!startName.trim() || !endName.trim()) {
    throw new Error("Enter both movie titles.");
  }
  if (normalizeName(startName) === normalizeName(endName)) {
    throw new Error("Choose two different movies.");
  }
  const graph = new Graph();
  const start = graph.upsert("movie", startName);
  const end = graph.upsert("movie", endName);
  return {
    graph,
    start,
    end,
    panels: [
      { kind: "movie", id: start },
      { kind: "movie", id: end },
    ],
    history: [[], []],
    view: "build",
    hasWon: false,
  };
}

const finishEdit = (game: Game): Game =>
  !game.hasWon && game.graph.shortestPath(game.start, game.end)
    ? { ...game, hasWon: true, view: "graph" }
    : game;

export function addConnection(
  game: Game,
  owner: EntityRef,
  name: string,
): Game {
  if (!name.trim()) throw new Error("Enter a name for the connection.");
  const graph = game.graph.clone();
  const id = graph.upsert(otherKind(owner.kind), name);
  if (owner.kind === "movie") graph.link(owner.id, id);
  else graph.link(id, owner.id);
  return finishEdit({ ...game, graph });
}

export function removeConnection(game: Game, owner: EntityRef, id: Id): Game {
  const graph = game.graph.clone();
  if (owner.kind === "movie") graph.unlink(owner.id, id);
  else graph.unlink(id, owner.id);
  return { ...game, graph };
}

export function renameInGame(
  game: Game,
  ref: EntityRef,
  rawName: string,
): Game {
  const name = rawName.trim();
  if (!name) throw new Error("A name cannot be empty.");
  const graph = game.graph.clone();
  const match = graph.findByName(ref.kind, name);
  if (!match || match === ref.id) {
    graph.rename(ref.kind, ref.id, name);
    return { ...game, graph };
  }
  if (
    ref.kind === "movie" &&
    [ref.id, match].includes(game.start) &&
    [ref.id, match].includes(game.end)
  ) {
    throw new Error("The two starting movies must stay distinct.");
  }
  const keep =
    ref.kind === "movie" && [game.start, game.end].includes(ref.id)
      ? ref.id
      : match;
  const drop = keep === ref.id ? match : ref.id;
  graph.relatedIds(ref.kind, drop).forEach((id) => {
    if (ref.kind === "movie") graph.link(keep, id);
    else graph.link(id, keep);
  });
  graph.delete(ref.kind, drop);
  graph.rename(ref.kind, keep, name);
  const remap = (panel: EntityRef): EntityRef =>
    panel.kind === ref.kind && panel.id === drop
      ? { ...panel, id: keep }
      : panel;
  return finishEdit({
    ...game,
    graph,
    panels: [remap(game.panels[0]), remap(game.panels[1])],
    history: [
      compactHistory(game.history[0].map(remap), remap(game.panels[0])),
      compactHistory(game.history[1].map(remap), remap(game.panels[1])),
    ],
  });
}

const compactHistory = (history: EntityRef[], current: EntityRef) =>
  history.filter(
    (ref, index) => entityKey(ref) !== entityKey(history[index + 1] ?? current),
  );

const setPanel = (
  game: Game,
  panel: Panel,
  ref: EntityRef,
  history: EntityRef[],
): Game => ({
  ...game,
  panels: panel === 0 ? [ref, game.panels[1]] : [game.panels[0], ref],
  history:
    panel === 0 ? [history, game.history[1]] : [game.history[0], history],
  view: "build",
});

export const focusPanel = (game: Game, panel: Panel, ref: EntityRef): Game =>
  setPanel(
    game,
    panel,
    ref,
    entityKey(ref) === entityKey(game.panels[panel])
      ? game.history[panel]
      : [...game.history[panel], game.panels[panel]],
  );

export function backPanel(game: Game, panel: Panel): Game {
  const previous = game.history[panel].at(-1);
  return previous
    ? setPanel(game, panel, previous, game.history[panel].slice(0, -1))
    : game;
}

export function reachable(graph: Graph, root: Id): Set<string> {
  const neighbors = new Map<string, string[]>();
  graph.appearances.forEach(({ movieId, actorId }) => {
    const movie = `movie:${movieId}`;
    const actor = `actor:${actorId}`;
    neighbors.set(movie, [...(neighbors.get(movie) ?? []), actor]);
    neighbors.set(actor, [...(neighbors.get(actor) ?? []), movie]);
  });
  const seen = new Set([`movie:${root}`]);
  const queue = [...seen];
  for (const key of queue) {
    for (const next of neighbors.get(key) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

export function panelForNode(game: Game, ref: EntityRef): Panel {
  if (game.graph.shortestPath(game.start, game.end)) return 0;
  return reachable(game.graph, game.end).has(entityKey(ref)) ? 1 : 0;
}

export function hints(library: Graph, game: Graph, ref: EntityRef): string[] {
  const name = normalizeName(entityName(game, ref));
  const related = otherKind(ref.kind);
  const existing = new Set(
    game
      .relatedIds(ref.kind, ref.id)
      .map((id) => normalizeName(entityName(game, { kind: related, id }))),
  );
  const matches = Object.values(
    ref.kind === "movie" ? library.movies : library.actors,
  )
    .filter((entity) => normalizeName(entity.name) === name)
    .flatMap((entity) => library.relatedIds(ref.kind, entity.id))
    .map((id) => entityName(library, { kind: related, id }));
  return [
    ...new Map(
      matches
        .filter((label) => label && !existing.has(normalizeName(label)))
        .map((label) => [normalizeName(label), label]),
    ).values(),
  ].sort((a, b) => a.localeCompare(b));
}

const connections = (graph: Graph): Discovery[] =>
  graph.appearances.flatMap(({ movieId, actorId }) => {
    const movie = graph.movies[movieId]?.name;
    const actor = graph.actors[actorId]?.name;
    if (!movie || !actor) {
      console.error("Skipping appearance due to missing movie or actor:", {
        movieId,
        actorId,
        movie,
        actor,
      });
      return [];
    }
    return {
      key: JSON.stringify([normalizeName(movie), normalizeName(actor)]),
      movie,
      actor,
    };
  });

export function discoveries(game: Graph, library: Graph): Discovery[] {
  const known = new Set(map("key")(connections(library)));
  return [
    ...new Map(
      connections(game)
        .filter(({ key }) => !known.has(key))
        .map((item) => [item.key, item]),
    ).values(),
  ].sort(
    (a, b) => a.movie.localeCompare(b.movie) || a.actor.localeCompare(b.actor),
  );
}

export function importDiscoveries(
  library: Graph,
  selected: Discovery[],
): Graph {
  const graph = library.clone();
  selected.forEach(({ movie, actor }) => {
    // Import only checked relationships, not those inferred from actor names.
    const movieId = graph.upsert("movie", movie, { inferAppearance: false });
    const actorId = graph.upsert("actor", actor, { inferAppearance: false });
    graph.link(movieId, actorId);
  });
  return graph;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function isGraphData(value: unknown): value is GraphData {
  if (
    !isRecord(value) ||
    !isRecord(value.movies) ||
    !isRecord(value.actors) ||
    !Array.isArray(value.appearances)
  )
    return false;
  const { movies, actors, appearances } = value;
  return (
    [movies, actors].every((collection) => {
      const entities = Object.values(collection);
      const isEntity = (entity: unknown): entity is Entity =>
        isRecord(entity) &&
        typeof entity.id === "string" &&
        collection[entity.id] === entity &&
        typeof entity.name === "string" &&
        !!entity.name.trim() &&
        (entity.notes === undefined || typeof entity.notes === "string") &&
        (entity.diary === undefined ||
          (Array.isArray(entity.diary) &&
            entity.diary.every(
              (entry) =>
                isRecord(entry) &&
                typeof entry.date === "string" &&
                typeof entry.text === "string",
            )));
      return (
        entities.every(isEntity) &&
        new Set(entities.map((entity) => normalizeName(entity.name))).size ===
          entities.length
      );
    }) &&
    appearances.every(
      (edge) =>
        isRecord(edge) &&
        typeof edge.movieId === "string" &&
        Object.hasOwn(movies, edge.movieId) &&
        typeof edge.actorId === "string" &&
        Object.hasOwn(actors, edge.actorId),
    )
  );
}

export function parseGame(raw: string): Game {
  const value: unknown = JSON.parse(raw);
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !isGraphData(value.graph) ||
    typeof value.start !== "string" ||
    typeof value.end !== "string" ||
    value.start === value.end ||
    !Object.hasOwn(value.graph.movies, value.start) ||
    !Object.hasOwn(value.graph.movies, value.end) ||
    typeof value.hasWon !== "boolean" ||
    (value.view !== "build" && value.view !== "graph")
  ) {
    throw new Error(
      "The saved game is unreadable. Start a new game to replace it.",
    );
  }
  const graph = new Graph({ data: value.graph });
  const isRef = (ref: unknown): ref is EntityRef =>
    isRecord(ref) &&
    (ref.kind === "movie" || ref.kind === "actor") &&
    typeof ref.id === "string" &&
    Object.hasOwn(ref.kind === "movie" ? graph.movies : graph.actors, ref.id);
  if (
    !Array.isArray(value.panels) ||
    value.panels.length !== 2 ||
    !isRef(value.panels[0]) ||
    !isRef(value.panels[1])
  ) {
    throw new Error(
      "The saved game's selected entries are missing. Start a new game to replace it.",
    );
  }
  const history = value.history === undefined ? [[], []] : value.history;
  const isHistory = (entries: unknown): entries is EntityRef[] =>
    Array.isArray(entries) && entries.every(isRef);
  if (
    !Array.isArray(history) ||
    history.length !== 2 ||
    !isHistory(history[0]) ||
    !isHistory(history[1])
  ) {
    throw new Error(
      "The saved game's navigation history is unreadable. Start a new game to replace it.",
    );
  }
  return {
    graph,
    start: value.start,
    end: value.end,
    panels: [value.panels[0], value.panels[1]],
    history: [
      compactHistory(history[0], value.panels[0]),
      compactHistory(history[1], value.panels[1]),
    ],
    view: value.view,
    hasWon: value.hasWon || !!graph.shortestPath(value.start, value.end),
  };
}
