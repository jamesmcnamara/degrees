import { expect, test } from "bun:test";
import { Graph } from "./graph";
import {
  defaultLocalMatchers,
  localSource,
  matchesSuggestionQuery,
  normalizeSuggestionText,
  type LocalSuggestionMatchers,
} from "./suggestions";

test("normalizes punctuation and filler words in suggestion queries", () => {
  expect(normalizeSuggestionText("The Spider-Man!")).toEqual(["spiderman"]);
  expect(matchesSuggestionQuery("spider-man", "The Spider Man")).toBe(true);
  expect(matchesSuggestionQuery("spider man", "The Spider-Man")).toBe(true);
});

test("matches normalized query terms within one edit", () => {
  expect(matchesSuggestionQuery("baso", "Basso")).toBe(true);
  expect(matchesSuggestionQuery("baso", "Bso")).toBe(true);
  expect(matchesSuggestionQuery("bso", "Basso")).toBe(false);
});

test("preserves suggestion labels while matching normalized titles", () => {
  const graph = new Graph();
  graph.upsert("movie", "The Spider-Man");
  const source = localSource(graph, "movie");

  expect(source("spider man")).toEqual([
    expect.objectContaining({ label: "The Spider-Man" }),
  ]);
});

test("matches actors by notes using the existing text matching rules", () => {
  const graph = new Graph();
  const actorId = graph.upsert("actor", "Willem Dafoe");
  graph.setActorNotes(actorId, "The Green Goblin");
  graph.upsert("actor", "Actor without notes");
  const source = localSource(graph, "actor");

  expect(source("green gobln")).toEqual([
    { id: actorId, label: "Willem Dafoe" },
  ]);
  expect(source("dafoe")).toEqual([
    { id: actorId, label: "Willem Dafoe" },
  ]);
  expect(source("unrelated")).toEqual([]);
});

test("name and notes matches do not duplicate actors or bypass exclusions", () => {
  const graph = new Graph();
  const actorId = graph.upsert("actor", "Green Actor");
  graph.setActorNotes(actorId, "Green Goblin");

  expect(localSource(graph, "actor")("green")).toEqual([
    { id: actorId, label: "Green Actor" },
  ]);
  expect(localSource(graph, "actor", new Set([actorId]))("goblin")).toEqual([]);
});

test("supports typed additional matchers for both movies and actors", () => {
  const graph = new Graph();
  const movieId = graph.upsert("movie", "Spider-Man");
  graph.setDiaryEntry(movieId, "2026-11-03", "Superhero adventure");
  const actorId = graph.upsert("actor", "Willem Dafoe");
  graph.setActorNotes(actorId, "Green Goblin");
  const matchers: LocalSuggestionMatchers = {
    movie: [
      (query, movie) =>
        movie.diary?.some((entry) =>
          matchesSuggestionQuery(query, entry.text),
        ) ?? false,
    ],
    actor: [
      ...defaultLocalMatchers.actor,
      (query, actor) =>
        query === "favorite" && actor.id === actorId,
    ],
  };

  expect(localSource(graph, "movie", new Set(), matchers)("adventure")).toEqual([
    { id: movieId, label: "Spider-Man" },
  ]);
  expect(localSource(graph, "movie")("adventure")).toEqual([]);
  expect(localSource(graph, "actor", new Set(), matchers)("favorite")).toEqual([
    { id: actorId, label: "Willem Dafoe" },
  ]);
  expect(localSource(graph, "actor", new Set(), matchers)("goblin")).toEqual([
    { id: actorId, label: "Willem Dafoe" },
  ]);
});

test("notes matches remain alphabetically sorted and limited to eight results", () => {
  const graph = new Graph();
  Array.from({ length: 10 }, (_, index) => 9 - index).forEach((index) => {
    const id = graph.upsert("actor", `Actor ${index}`);
    graph.setActorNotes(id, "Supporting role");
  });
  const source = localSource(graph, "actor");
  const expectedLabels = Array.from({ length: 8 }, (_, index) => `Actor ${index}`);

  expect(source("supporting")).toEqual(
    expectedLabels.map((label) => expect.objectContaining({ label })),
  );
  expect(source("   ")).toEqual(
    expectedLabels.map((label) => expect.objectContaining({ label })),
  );
});
