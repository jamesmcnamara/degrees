/**
 * Pure, immutable operations over `GraphData`.
 *
 * The data is a bipartite graph (movies <-> actors joined by appearances).
 * Pathfinding walks from movie to movie through their shared actors.
 */

import { produce } from "immer";
import { filter, map, not, some } from "shades";
import { newId } from "./id";
import { matchesMovieFilter, type MovieFilter } from "./movieFilter";
import type {
  Actor,
  Appearance,
  DiaryEntry,
  EntityKind,
  GraphData,
  Id,
  Movie,
} from "./types";

interface GraphOptions {
  data?: GraphData;
  isCloning?: boolean;
}
export class Graph {
  private _data: GraphData = {
    movies: {},
    actors: {},
    appearances: [],
  };

  constructor({ data, isCloning }: GraphOptions = {}) {
    if (data) {
      this._data = data;
    }
    if (!isCloning) {
      // Normalize diary entries and entity names on construction.
      this._data = produce(this._data, (draft) => {
        for (const movie of Object.values(draft.movies)) {
          movie.diary = normalizeDiary(movie.diary);
        }
      });
    }
  }

  get movies(): Readonly<Record<Id, Movie>> {
    return this._data.movies;
  }

  get actors(): Readonly<Record<Id, Actor>> {
    return this._data.actors;
  }

  get appearances(): ReadonlyArray<Appearance> {
    return this._data.appearances;
  }

  findByName(kind: EntityKind, name?: string): Id | undefined {
    if (!name) return undefined;
    const target = normalizeName(name);
    return Object.values(
      kind === "movie" ? this._data.movies : this._data.actors,
    ).find((e) => normalizeName(e.name) === target)?.id;
  }

  findById(kind: "movie", id: Id): Movie | undefined;
  findById(kind: "actor", id: Id): Actor | undefined;
  findById(kind: EntityKind, id: Id): Movie | Actor | undefined {
    return kind === "movie" ? this._data.movies[id] : this._data.actors[id];
  }

  upsert(
    kind: EntityKind,
    rawName: string,
    { inferAppearance = true } = {},
  ): Id {
    const name = rawName.trim();
    const existing = this.findByName(kind, name);
    if (existing) return existing;

    const id = newId();
    this._data = produce(this._data, (draft) => {
      if (kind === "movie") {
        draft.movies[id] = { id, name, diary: [] };
      } else {
        draft.actors[id] = { id, name };
        // special case for actors with " from <movie>" in their name
        const [_, movie] = name.split(/ from /i);
        if (movie && inferAppearance) {
          const movieId = this.findByName("movie", movie);
          if (movieId) {
            draft.appearances.push({ movieId, actorId: id });
          } else {
            const movieId = newId();
            draft.movies[movieId] = { id: movieId, name: movie, diary: [] };
            draft.appearances.push({
              movieId,
              actorId: id,
            });
          }
        }
      }
    });
    return id;
  }

  rename(kind: EntityKind, id: Id, name: string) {
    this._data = produce(this._data, (draft) => {
      const entity = draft[kind === "movie" ? "movies" : "actors"][id];
      if (entity) {
        entity.name = name;
      }
    });
  }

  delete(kind: EntityKind, id: Id) {
    const key = kind === "movie" ? "movies" : "actors";
    const matcher = kind === "movie" ? { movieId: id } : { actorId: id };
    this._data = produce(this._data, (draft) => {
      delete draft[key][id];
      draft.appearances = filter(not(matcher))(draft.appearances);
    });
  }

  merge(kind: EntityKind, sourceId: Id, targetId: Id) {
    const key = kind === "movie" ? "movies" : "actors";
    if (!this._data[key][sourceId] || !this._data[key][targetId]) {
      throw new Error("Both entries must exist before merging.");
    }
    if (sourceId === targetId) return;

    const linked = new Set(this.relatedIds(kind, targetId));
    this._data = produce(this._data, (draft) => {
      if (kind === "actor") {
        const source = draft.actors[sourceId]!;
        const target = draft.actors[targetId]!;
        if (source.notes) {
          target.notes = mergeText(target.notes ?? "", source.notes);
        }
      } else {
        const source = draft.movies[sourceId]!;
        const target = draft.movies[targetId]!;
        if (target.tv === undefined && source.tv !== undefined) {
          target.tv = source.tv;
        }
        const diary = target.diary ?? [];
        source.diary?.forEach((entry) => {
          const existing = diary.find(({ date }) => date === entry.date);
          if (existing) existing.text = mergeText(existing.text, entry.text);
          else diary.push({ ...entry });
        });
        target.diary = diary;
      }
      draft.appearances = draft.appearances.flatMap((appearance) => {
        const ownerId = kind === "movie" ? appearance.movieId : appearance.actorId;
        if (ownerId !== sourceId) return [appearance];
        const relatedId = kind === "movie" ? appearance.actorId : appearance.movieId;
        if (linked.has(relatedId)) return [];
        linked.add(relatedId);
        return [
          {
            ...appearance,
            ...(kind === "movie" ? { movieId: targetId } : { actorId: targetId }),
          },
        ];
      });
      delete draft[key][sourceId];
    });
  }

  private hasAppearance = (movieId?: Id, actorId?: Id) =>
    some({ movieId, actorId })(this._data.appearances);

  hasAppearanceByName = (movie?: string, actor?: string) => {
    return this.hasAppearance(
      this.findByName("movie", movie),
      this.findByName("actor", actor),
    );
  };

  link(movieId: Id, actorId: Id) {
    if (!this.hasAppearance(movieId, actorId)) {
      this._data = produce(this._data, (draft) => {
        draft.appearances.push({ movieId, actorId });
      });
    }
  }

  unlink(movieId: Id, actorId: Id) {
    this._data = produce(this._data, (draft) => {
      draft.appearances = filter(not({ movieId, actorId }))(draft.appearances);
    });
  }

  setActorNotes(actorId: Id, notes: string) {
    this._data = produce(this._data, (draft) => {
      const actor = draft.actors[actorId];
      if (actor) {
        actor.notes = notes;
      }
    });
  }

  setMovieTv(movieId: Id, tv: boolean) {
    this._data = produce(this._data, (draft) => {
      const movie = draft.movies[movieId];
      if (!movie) throw new Error("Movie not found.");
      movie.tv = tv;
    });
  }

  setDiaryEntry(movieId: Id, date: string, text: string) {
    this._data = produce(this._data, (draft) => {
      const movie = draft.movies[movieId];
      if (!movie) {
        return;
      }
      const existing = movie.diary?.find((entry) => entry.date === date);
      if (existing) {
        existing.text = text;
      } else {
        movie.diary = movie.diary ?? [];
        movie.diary.push({ date, text });
      }
    });
  }

  /** Ids of entities linked to `id` (the opposite kind). */
  relatedIds = (kind: EntityKind, id: Id): Id[] =>
    kind === "movie"
      ? map("actorId")(filter({ movieId: id })(this._data.appearances))
      : map("movieId")(filter({ actorId: id })(this._data.appearances));

  filterMovies(movieFilter: MovieFilter): Graph {
    if (movieFilter === "all") return this;

    const movies = Object.fromEntries(
      Object.entries(this.movies).filter(([, movie]) =>
        matchesMovieFilter(movie, movieFilter),
      ),
    );
    const appearances = this.appearances.filter(({ movieId }) =>
      Object.hasOwn(movies, movieId),
    );
    const actorIds = new Set(appearances.map(({ actorId }) => actorId));
    const actors = Object.fromEntries(
      Object.entries(this.actors).filter(([id]) => actorIds.has(id)),
    );
    return new Graph({ data: { movies, actors, appearances }, isCloning: true });
  }

  /** Build movie-vs-movie edges (one per pair, listing every shared actor). */
  movieProjection = (): ProjectionEdge[] => {
    const { actorMovies } = this.buildAdjacency();
    const edges = new Map<string, ProjectionEdge>();
    for (const [actorId, movies] of actorMovies) {
      for (let i = 0; i < movies.length; i++) {
        for (let j = i + 1; j < movies.length; j++) {
          const a = movies[i]!;
          const b = movies[j]!;
          const key = pairKey(a, b);
          const edge = edges.get(key);
          if (edge) edge.actorIds.push(actorId);
          else edges.set(key, { source: a, target: b, actorIds: [actorId] });
        }
      }
    }
    return [...edges.values()];
  };

  private buildAdjacency = (): Adjacency => {
    const movieActors = new Map<Id, Id[]>();
    const actorMovies = new Map<Id, Id[]>();
    for (const { movieId, actorId } of this.appearances) {
      pushTo(movieActors, movieId, actorId);
      pushTo(actorMovies, actorId, movieId);
    }
    return { movieActors, actorMovies };
  };

  shortestPath = (startMovie: Id, endMovie: Id): PathResult | null => {
    if (startMovie === endMovie) return { movies: [startMovie], actors: [] };

    const { movieActors, actorMovies } = this.buildAdjacency();
    const prev = new Map<Id, { movie: Id; actor: Id }>();
    const visited = new Set<Id>([startMovie]);
    const queue: Id[] = [startMovie];

    while (queue.length) {
      const current = queue.shift()!;
      for (const actorId of movieActors.get(current) ?? []) {
        for (const next of actorMovies.get(actorId) ?? []) {
          if (visited.has(next)) continue;
          visited.add(next);
          prev.set(next, { movie: current, actor: actorId });
          if (next === endMovie) {
            return reconstruct(prev, startMovie, endMovie);
          }
          queue.push(next);
        }
      }
    }
    return null;
  };

  // Cheap "clone": Graph mutators always replace `_data` with a fresh
  // immer-produced object (structural sharing, no deep copy), so wrapping
  // the current `_data` in a new Graph gives an independent, stable
  // snapshot without copying the whole graph.
  clone(): Graph {
    return new Graph({ data: this._data, isCloning: true });
  }

  stringify() {
    return JSON.stringify(this._data);
  }

  toJSON(): GraphData {
    return this._data;
  }
}

const normalizeDiary = (diary: DiaryEntry[] | undefined): DiaryEntry[] =>
  Array.isArray(diary)
    ? diary.filter(
        (entry) =>
          typeof entry?.date === "string" && typeof entry.text === "string",
      )
    : [];

const mergeText = (target: string, source: string): string =>
  !source || target === source ? target : !target ? source : `${target}\n\n${source}`;

export const normalizeName = (s: string): string => s.trim().toLowerCase();

// ---------------------------------------------------------------------------
// Movie projection + pathfinding
// ---------------------------------------------------------------------------

const pushTo = <K, V>(map: Map<K, V[]>, key: K, value: V) => {
  const arr = map.get(key);
  if (arr) arr.push(value);
  else map.set(key, [value]);
};

interface Adjacency {
  movieActors: Map<Id, Id[]>;
  actorMovies: Map<Id, Id[]>;
}

const pairKey = (a: Id, b: Id) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** An edge in the movie-only projection, labelled by the shared actor(s). */
export interface ProjectionEdge {
  source: Id;
  target: Id;
  actorIds: Id[];
}

/** The shortest connection between two movies. */
export interface PathResult {
  /** Movie ids from start to end. */
  movies: Id[];
  /** Connecting actor between consecutive movies (length = movies.length - 1). */
  actors: Id[];
}

/**
 * Breadth-first search over the movie projection. Returns the shortest path
 * (fewest hops / "degrees of separation") or null if unconnected.
 */
interface MovieLink {
  movie: Id;
  actor: Id;
}

const reconstruct = (
  prev: Map<Id, MovieLink>,
  start: Id,
  end: Id,
): PathResult => {
  const movies: Id[] = [end];
  const actors: Id[] = [];
  let cursor = end;
  while (cursor !== start) {
    const step = prev.get(cursor)!;
    movies.push(step.movie);
    actors.push(step.actor);
    cursor = step.movie;
  }
  movies.reverse();
  actors.reverse();
  return { movies, actors };
};
