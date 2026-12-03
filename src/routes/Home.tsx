/** Landing screen: jump into the game or manage movies and actors. */

import { ENTITY_CONFIG } from "@/lib/entityConfig";
import * as store from "@/lib/store";
import { useGraph } from "@/lib/store";
import type { EntityKind } from "@/lib/types";
import { useId, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { gameTitle } from "@/lib/game";
import { useGame } from "@/lib/gameStore";

const PAGE_SIZE = 50;

export function Home() {
  const data = useGraph();
  const { game, error: gameError } = useGame();
  const { movies, actors, emptyMovies, emptyActors } = useMemo(() => {
    const byName = (a: { name: string }, b: { name: string }) =>
      normalize(a.name).localeCompare(normalize(b.name));
    const movies = Object.values(data.movies).sort(byName);
    const actors = Object.values(data.actors).sort(byName);
    const connectedMovies = new Set(
      data.appearances.map(({ movieId }) => movieId),
    );
    const connectedActors = new Set(
      data.appearances.map(({ actorId }) => actorId),
    );
    return {
      movies,
      actors,
      emptyMovies: movies.filter(
        (movie) => !connectedMovies.has(movie.id) && movie.diary?.length === 0,
      ),
      emptyActors: actors.filter((actor) => !connectedActors.has(actor.id)),
    };
  }, [data]);

  return (
    <div className="home">
      <Link href="/graph" className="cta" data-tour="find-connection">
        🎬 Find a connection
      </Link>
      <Link
        href={game ? `/game/${game.view}` : "/game"}
        className="btn home-game"
        data-tour="build-connection"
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
      <h1 data-tour="graveyard">Graveyard</h1>
      <EntityList kind="movie" entities={emptyMovies} />
      <EntityList kind="actor" entities={emptyActors} />
    </div>
  );
}

interface EntityListProps {
  kind: EntityKind;
  entities: { id: string; name: string }[];
}

function EntityList({ kind, entities }: EntityListProps) {
  const [, navigate] = useLocation();
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [isExpanded, setIsExpanded] = useState(true);
  const config = ENTITY_CONFIG[kind];
  const contentId = useId();

  const filtered = search
    ? entities.filter((e) => normalize(e.name).includes(normalize(search)))
    : entities;

  return (
    <section className="list">
      <header className="list__header" data-tour={`${kind}-list`}>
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
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
        />
        {entities.length === 0 ? (
          <p className="muted">No {config.noun.toLowerCase()}s yet.</p>
        ) : (
          <ul className="rows">
            {filtered.slice(0, visibleCount).map((e) => (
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
        {filtered.length > visibleCount && (
          <button
            type="button"
            className="btn list__more"
            aria-controls={contentId}
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
          >
            Show {Math.min(PAGE_SIZE, filtered.length - visibleCount)} more
          </button>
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
