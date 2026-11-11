import { expect, test } from "bun:test";
import { Graph } from "@/lib/graph";
import { graphElements, pathElementIds } from "./EntityGraph";

test("the shared renderer includes both kinds, isolated nodes, and appearance edges", () => {
  const graph = new Graph();
  const first = graph.upsert("movie", "A");
  const last = graph.upsert("movie", "B");
  graph.upsert("movie", "Isolated");
  const actor = graph.upsert("actor", "Alice");
  graph.link(first, actor);
  graph.link(last, actor);
  const elements = graphElements(graph);
  expect(
    elements.filter((element) => element.data.kind === "movie"),
  ).toHaveLength(3);
  expect(
    elements.filter((element) => element.data.kind === "actor"),
  ).toHaveLength(1);
  expect(elements.filter((element) => element.data.source)).toHaveLength(2);
  const path = graph.shortestPath(first, last)!;
  expect(path.actors).toHaveLength(1);
  const highlighted = pathElementIds(path);
  expect(highlighted).toHaveLength(5);
  expect(
    highlighted.every((id) =>
      elements.some((element) => element.data.id === id),
    ),
  ).toBe(true);

  const excluded = graph.clone();
  excluded.delete("actor", actor);
  expect(excluded.shortestPath(first, last)).toBeNull();
  expect(graphElements(excluded)).toHaveLength(3);
  expect(graph.shortestPath(first, last)).toEqual(path);
});

test("movie and actor IDs are namespaced in the canvas", () => {
  const graph = new Graph({
    data: {
      movies: { same: { id: "same", name: "Same title" } },
      actors: { same: { id: "same", name: "Same name" } },
      appearances: [{ movieId: "same", actorId: "same" }],
    },
  });
  const elements = graphElements(graph);
  expect(new Set(elements.map((element) => element.data.id)).size).toBe(3);
  expect(elements[2]?.data.source).toBe("movie:same");
  expect(elements[2]?.data.target).toBe("actor:same");
});
