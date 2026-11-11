import { expect, test } from "bun:test";
import { Graph } from "../lib/graph";
import { movieLinkDestination } from "./OpenMovie";

test("movie links match local titles ignoring case and edge whitespace", () => {
  const graph = new Graph();
  const id = graph.upsert("movie", "Alien");
  graph.upsert("actor", "Aliens");
  const before = graph.stringify();

  expect(movieLinkDestination(graph, "?title=%20aLIEn%20")).toBe(`/movie/${id}`);
  expect(graph.stringify()).toBe(before);
});

test("missing movies retain special characters through a single URL decode", () => {
  const graph = new Graph();
  const before = graph.stringify();
  for (const title of [
    "Amélie & Co. + #1 / What's next?",
    "100% Fun: %26 isn't &",
    "<script>alert('movie')</script>",
  ]) {
    const search = new URLSearchParams({ title }).toString();
    const destination = movieLinkDestination(graph, search);
    expect(destination).not.toBeNull();
    const url = new URL(destination!, "https://six-degrees.example");
    expect(url.pathname).toBe("/movie/new");
    expect(url.searchParams.get("title")).toBe(title);
    expect(movieLinkDestination(graph, search)).toBe(destination);
  }
  expect(graph.stringify()).toBe(before);
});

test("absent or blank titles cannot open a movie or change the graph", () => {
  const graph = new Graph();
  const before = graph.stringify();
  for (const search of ["", "?title=", "?title=%20%20%09%0A", "?name=Alien"]) {
    expect(movieLinkDestination(graph, search)).toBeNull();
  }
  expect(graph.stringify()).toBe(before);
});
