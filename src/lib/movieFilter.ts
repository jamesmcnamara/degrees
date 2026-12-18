import type { Movie } from "./types";

export type MovieFilter = "all" | "movies" | "tv";

export const matchesMovieFilter = (movie: Movie, filter: MovieFilter): boolean =>
  filter === "all" || (movie.tv === true) === (filter === "tv");
