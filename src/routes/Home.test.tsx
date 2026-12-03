import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { Home } from "./Home";
import {
  deleteEntity,
  linkAppearance,
  setDiaryEntry,
  upsertEntity,
} from "../lib/store";
import type { EntityKind, Id } from "../lib/types";

test("Home limits each list to 50 rows and preserves Graveyard membership", () => {
  const created: { kind: EntityKind; id: Id }[] = [];
  const add = (kind: EntityKind, name: string) => {
    const id = upsertEntity(kind, name);
    created.push({ kind, id });
    return id;
  };

  try {
    const watched = add("movie", "000 Watched movie");
    setDiaryEntry(watched, "2026-11-01", "Watched");
    const connectedMovie = add("movie", "001 Connected movie");
    const connectedActor = add("actor", "001 Connected actor");
    linkAppearance(connectedMovie, connectedActor);
    for (let i = 0; i < 55; i++) {
      add("movie", `Test movie ${String(i).padStart(3, "0")}`);
      add("actor", `Test actor ${String(i).padStart(3, "0")}`);
    }

    const html = renderToStaticMarkup(
      <Router ssrPath="/">
        <Home />
      </Router>,
    );
    const [library, graveyard] = html.split('<h1 data-tour="graveyard">Graveyard</h1>');
    expect(html.match(/class="row"/g)).toHaveLength(200);
    expect(library).toContain("000 Watched movie");
    expect(library).toContain("001 Connected movie");
    expect(library).toContain("001 Connected actor");
    expect(graveyard).not.toContain("000 Watched movie");
    expect(graveyard).not.toContain("001 Connected movie");
    expect(graveyard).not.toContain("001 Connected actor");
    expect(graveyard).toContain("Test movie 000");
    expect(graveyard).toContain("Test actor 000");
    expect(html).not.toContain("Test movie 054");
    expect(html).not.toContain("Test actor 054");
    expect(html.match(/Show \d+ more/g)).toEqual([
      "Show 7 more",
      "Show 6 more",
      "Show 5 more",
      "Show 5 more",
    ]);
    const ids = [...html.matchAll(/<div id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
  } finally {
    created.forEach(({ kind, id }) => deleteEntity(kind, id));
  }
});
