/** Landing screen: jump into the game or manage movies and actors. */

import { ENTITY_CONFIG } from "@/lib/entityConfig";
import * as store from "@/lib/store";
import { useGraph } from "@/lib/store";
import type { EntityKind, Id } from "@/lib/types";
import { useState } from "react";
import { filter } from "shades";
import { Link, useLocation } from "wouter";
import { gameTitle } from "@/lib/game";
import { useGame } from "@/lib/gameStore";

export function Home() {
  const data = useGraph();
  const { game, error: gameError } = useGame();
  const movies = Object.values(data.movies).sort((a, b) =>
    normalize(a.name).localeCompare(normalize(b.name)),
  );
  const actors = Object.values(data.actors).sort((a, b) =>
    normalize(a.name).localeCompare(normalize(b.name)),
  );

  // creates a predicate which, given an Id, returns whether it has no related members
  const isAnEmpty = (kind: EntityKind) => (id: Id) => {
    const isEmpty = data.relatedIds(kind, id).length === 0;
    if (kind === "actor") return isEmpty;
    return isEmpty && data.findById("movie", id)?.diary?.length === 0;
  };

  return (
    <div className="home">
      <Link href="/graph" className="cta">
        🎬 Find a connection
      </Link>
      <Link
        href={game ? `/game/${game.view}` : "/game"}
        className="btn home-game"
      >
        {game
          ? "Resume game"
          : gameError
            ? "Recover game"
            : "Build a connection"}
        <span className="muted">
          {game
            ? gameTitle(game)
            : "Start with two films and make your own connections"}
        </span>
      </Link>

      <EntityList kind="movie" entities={movies} />
      <EntityList kind="actor" entities={actors} />
      <h1>Graveyard</h1>
      <EntityList
        kind="movie"
        entities={filter({ id: isAnEmpty("movie") })(movies)}
      />
      <EntityList
        kind="actor"
        entities={filter({ id: isAnEmpty("actor") })(actors)}
      />
    </div>
  );
}

interface EntityListProps {
  kind: EntityKind;
  entities: { id: string; name: string }[];
}

function EntityList({ kind, entities }: EntityListProps) {
  const [, navigate] = useLocation();
  const [search, setSearch] = useState<string | undefined>(undefined);
  const [isExpanded, setIsExpanded] = useState(true);
  const config = ENTITY_CONFIG[kind];
  const contentId = `${kind}-list`;

  const filtered = search
    ? entities.filter((e) => normalize(e.name).includes(normalize(search)))
    : entities;

  return (
    <section className="list">
      <header className="list__header">
        <h2>
          <button
            type="button"
            className="list__toggle"
            aria-expanded={isExpanded}
            aria-controls={contentId}
            onClick={() => setIsExpanded((expanded) => !expanded)}
          >
            <span aria-hidden="true">{isExpanded ? "▾" : "▸"}</span>
            {config.noun}s <span className="muted">({entities.length})</span>
          </button>
        </h2>
        <Link href={config.path("new")} className="btn btn--small">
          + Add
        </Link>
      </header>
      <div id={contentId} hidden={!isExpanded}>
        <input
          type="text"
          name={`${kind}-search`}
          className="list__search"
          placeholder={`Search ${config.noun.toLowerCase()}s…`}
          aria-label={`Search ${config.noun.toLowerCase()}s`}
          value={search ?? ""}
          onChange={(e) => setSearch(e.target.value)}
        />
        {entities.length === 0 ? (
          <p className="muted">No {config.noun.toLowerCase()}s yet.</p>
        ) : (
          <ul className="rows">
            {filtered.map((e) => (
              <li key={e.id} className="row">
                <button
                  type="button"
                  className="row__label"
                  onClick={() => navigate(config.path(e.id))}
                >
                  {e.name}
                </button>
                <button
                  type="button"
                  className="row__remove"
                  aria-label={`Delete ${e.name}`}
                  onClick={() => store.deleteEntity(kind, e.id)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

const normalize = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/^the\s+/, "");
