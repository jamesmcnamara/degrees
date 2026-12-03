import { expect, test } from "bun:test";
import { hasSeenTour, markTourSeen, pickTour, screenFor } from "./tours";

test("new and existing entries share a screen, so a redirect between them keeps the tour", () => {
  expect(screenFor("/movie/new")).toBe("movie");
  expect(screenFor("/movie/abc")).toBe("movie");
  expect(screenFor("/actor/new")).toBe("actor");
  expect(new Set(["/game", "/game/build", "/game/graph"].map(screenFor)).size).toBe(3);
  expect(screenFor("/open/movie")).toBeUndefined();
  expect(screenFor("/missing")).toBeUndefined();
});

test("each visit plays the next unseen tour, then Help replays the last one", () => {
  const first = { id: "first", steps: [] };
  const second = { id: "second", steps: [] };
  const seen = new Set<string>();
  expect(pickTour([first, second], (id) => seen.has(id))).toEqual({ tour: first, auto: true });
  seen.add("first");
  expect(pickTour([first, second], (id) => seen.has(id))).toEqual({ tour: second, auto: true });
  seen.add("second");
  expect(pickTour([first, second], (id) => seen.has(id))).toEqual({ tour: second, auto: false });
});

test("remembering a started or skipped tour does not suppress other screens or touch library data", () => {
  const data = new Map([["six-degrees", "library"]]);
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
  expect(hasSeenTour(storage, "movie")).toBe(false);
  markTourSeen(storage, "movie");
  expect(hasSeenTour(storage, "movie")).toBe(true);
  expect(hasSeenTour(storage, "actor")).toBe(false);
  expect(data.get("six-degrees")).toBe("library");
});

test("storage failures reach the caller so onboarding can report them", () => {
  expect(() => hasSeenTour({ getItem: () => { throw new Error("blocked"); } }, "home")).toThrow("blocked");
  expect(() => markTourSeen({ setItem: () => { throw new Error("full"); } }, "home")).toThrow("full");
});
