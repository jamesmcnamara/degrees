import { expect, test } from "bun:test";
import { Graph } from "./graph";
import type { Id } from "./types";

/** Build a small graph and return helpers to resolve ids by name. */
const buildFixture = () => {
  let graph: Graph = new Graph();
  const ids: Record<string, Id> = {};

  const movie = (name: string) => {
    const id = graph.upsert("movie", name);
    ids[name] = id;
    return id;
  };
  const actor = (name: string) => {
    const id = graph.upsert("actor", name);
    ids[name] = id;
    return id;
  };

  const link = (m: string, a: string) => {
    movie(m);
    actor(a);
    graph.link(ids[m]!, ids[a]!);
  };

  // A --Alice-- B --Bob-- C ; D is isolated.
  link("A", "Alice");
  link("B", "Alice");
  link("B", "Bob");
  link("C", "Bob");
  movie("D");

  return { get: () => graph, ids, movie, link, actor };
};

test("upsertEntity de-duplicates by case-insensitive name", () => {
  let graph = new Graph();
  const id1 = graph.upsert("movie", "Heat");
  const id2 = graph.upsert("movie", "  heat ");
  expect(id1).toBe(id2);
  expect(Object.keys(graph.movies)).toHaveLength(1);
  expect(graph.movies[id1]?.diary).toEqual([]);
});

test("movies created from actor names can be opened and deleted by id", () => {
  const graph = new Graph();
  const actorId = graph.upsert("actor", "Someone From Best Planet");
  const movieId = graph.findByName("movie", "Best Planet")!;

  expect(graph.movies[movieId]?.name).toBe("Best Planet");
  expect(graph.relatedIds("actor", actorId)).toEqual([movieId]);

  graph.delete("movie", movieId);

  expect(Object.values(graph.movies)).toEqual([]);
  expect(graph.appearances).toEqual([]);
  expect(graph.actors[actorId]).toBeDefined();
  const restored = new Graph({ data: JSON.parse(graph.stringify()) });
  expect(restored.findByName("movie", "Best Planet")).toBeUndefined();
});

test("actor names reuse an existing movie rather than creating another", () => {
  const graph = new Graph();
  const movieId = graph.upsert("movie", "Best Planet");
  const actorId = graph.upsert("actor", "Someone from Best Planet");

  expect(Object.keys(graph.movies)).toEqual([movieId]);
  expect(graph.relatedIds("actor", actorId)).toEqual([movieId]);
});

test("setDiaryEntry creates and updates one entry per movie and date", () => {
  const graph = new Graph();
  const movieId = graph.upsert("movie", "Heat");

  graph.setDiaryEntry(movieId, "2026-07-28", "Great");
  graph.setDiaryEntry(movieId, "2026-07-28", "Still great");

  expect(graph.movies[movieId]?.diary).toEqual([
    { date: "2026-07-28", text: "Still great" },
  ]);
});

test("actor notes can be added, edited, and cleared", () => {
  const graph = new Graph();
  const actorId = graph.upsert("actor", "Al Pacino");

  expect(graph.actors[actorId]?.notes).toBeUndefined();

  graph.setActorNotes(actorId, "Great in Heat.\nWatch more.");
  expect(graph.actors[actorId]?.notes).toBe("Great in Heat.\nWatch more.");

  graph.setActorNotes(actorId, "Also great in The Insider.");
  expect(graph.actors[actorId]?.notes).toBe("Also great in The Insider.");

  graph.setActorNotes(actorId, "");
  expect(graph.actors[actorId]?.notes).toBe("");
});

test("actor notes survive serialization and preserve earlier snapshots", () => {
  const graph = new Graph();
  const actorId = graph.upsert("actor", "Al Pacino");
  graph.setActorNotes(actorId, "Great in Heat.\nWatch more.");
  const snapshot = graph.clone();

  const restored = new Graph({ data: JSON.parse(graph.stringify()) });
  expect(restored.actors[actorId]?.notes).toBe("Great in Heat.\nWatch more.");

  graph.setActorNotes(actorId, "Changed");
  graph.rename("actor", actorId, "Pacino");
  expect(snapshot.actors[actorId]?.notes).toBe("Great in Heat.\nWatch more.");
  expect(graph.actors[actorId]?.notes).toBe("Changed");
});

test("clone returns an independent graph snapshot", () => {
  const graph = new Graph();
  const movieId = graph.upsert("movie", "Heat");
  graph.setDiaryEntry(movieId, "2026-07-28", "Original");
  const clone = graph.clone();

  graph.setDiaryEntry(movieId, "2026-07-28", "Changed");

  expect(clone).not.toBe(graph);
  expect(clone.movies[movieId]?.diary?.[0]?.text).toBe("Original");
});

test("constructor gives legacy movies an empty diary", () => {
  const graph = new Graph({
    data: {
      movies: {
        heat: { id: "heat", name: "Heat" },
      },
      actors: {},
      appearances: [],
    },
  });

  expect(graph.movies.heat?.diary).toEqual([]);
});

test("relatedIds returns the opposite-kind neighbours", () => {
  const { get, ids } = buildFixture();
  expect(get().relatedIds("movie", ids.B!).sort()).toEqual(
    [ids.Alice!, ids.Bob!].sort(),
  );
  expect(get().relatedIds("actor", ids.Alice!).sort()).toEqual(
    [ids.A!, ids.B!].sort(),
  );
});

test("movieProjection links movies that share an actor", () => {
  const { get, ids } = buildFixture();
  const edges = get().movieProjection();
  const pair = edges.find(
    (e) =>
      (e.source === ids.A && e.target === ids.B) ||
      (e.source === ids.B && e.target === ids.A),
  );
  expect(pair).toBeDefined();
  expect(pair!.actorIds).toEqual([ids.Alice!]);
});

test("shortestPath finds the actor chain between two movies", () => {
  const { get, ids } = buildFixture();
  const result = get().shortestPath(ids.A!, ids.C!);
  expect(result).not.toBeNull();
  expect(result!.movies).toEqual([ids.A!, ids.B!, ids.C!]);
  expect(result!.actors).toEqual([ids.Alice!, ids.Bob!]);
});

test("shortestPath returns null when disconnected", () => {
  const { get, ids } = buildFixture();
  expect(get().shortestPath(ids.A!, ids.D!)).toBeNull();
});

test("shortestPath of a movie to itself is zero degrees", () => {
  const { get, ids } = buildFixture();
  expect(get().shortestPath(ids.A!, ids.A!)).toEqual({
    movies: [ids.A!],
    actors: [],
  });
});

test("deleteEntity removes the node and its appearances", () => {
  const { get, ids } = buildFixture();
  const graph = get();
  graph.delete("actor", ids.Alice!);
  expect(graph.actors[ids.Alice!]).toBeUndefined();
  expect(graph.appearances.some((a) => a.actorId === ids.Alice)).toBe(false);
  // A is now only reachable to nothing; A->C no longer connected.
  expect(graph.shortestPath(ids.A!, ids.C!)).toBeNull();
});

test("unlinkAppearance removes a single edge", () => {
  const { get, ids } = buildFixture();
  const graph = get();
  graph.unlink(ids.B!, ids.Bob!);
  expect(graph.relatedIds("movie", ids.B!)).toEqual([ids.Alice!]);
});
