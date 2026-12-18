/** Domain types for the six-degrees graph. */

export type Id = string;

/** The two kinds of node in the bipartite graph. */
export type EntityKind = "movie" | "actor";

export interface EntityRef {
  kind: EntityKind;
  id: Id;
}

export const entityKey = ({ kind, id }: EntityRef) => `${kind}:${id}`;

/** A node. Movies and actors share the same shape; `name` is the display string. */
export interface Entity {
  id: Id;
  name: string;
}

export interface DiaryEntry {
  /** Local calendar date for the viewing day, formatted as YYYY-MM-DD. */
  date: string;
  text: string;
}

export interface Movie extends Entity {
  diary?: DiaryEntry[];
  tv?: boolean;
}

export interface Actor extends Entity {
  notes?: string;
}

/** A bipartite edge: an actor appears in a movie. */
export interface Appearance {
  movieId: Id;
  actorId: Id;
}

/** A library or game graph, serialised as JSON into localStorage. */
export interface GraphData {
  movies: Record<Id, Movie>;
  actors: Record<Id, Actor>;
  appearances: Appearance[];
}

/** The kind opposite to the given one. */
export const otherKind = (kind: EntityKind): EntityKind =>
  kind === "movie" ? "actor" : "movie";
