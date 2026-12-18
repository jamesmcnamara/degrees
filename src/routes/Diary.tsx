import { DiaryEntry } from "@/components/DiaryEntry";
import { MovieFilterSelect } from "@/components/MovieFilterSelect";
import { chronologicalDiary, formatDiaryDate } from "@/lib/diary";
import { matchesMovieFilter, type MovieFilter } from "@/lib/movieFilter";
import { useGraph } from "@/lib/store";
import { useState } from "react";

export function Diary() {
  const graph = useGraph();
  const entries = chronologicalDiary(graph.movies);
  const [filter, setFilter] = useState("");
  const [movieFilter, setMovieFilter] = useState<MovieFilter>("all");
  const query = filter.trim().toLowerCase();
  const filteredEntries = entries.filter(
    (entry) =>
      matchesMovieFilter(entry.movie, movieFilter) &&
      (!query ||
        [entry.movie.name, entry.text, entry.date, formatDiaryDate(entry.date)]
          .some((value) => value.toLowerCase().includes(query))),
  );

  if (entries.length === 0) {
    return <p className="muted">No diary entries yet.</p>;
  }

  return (
    <div className="diary">
      <input
        type="search"
        className="diary__filter"
        placeholder="Filter diary entries…"
        aria-label="Filter diary entries"
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
      />
      <MovieFilterSelect value={movieFilter} onChange={setMovieFilter} />
      {filteredEntries.length > 0 ? (
        filteredEntries.map((entry) => (
          <DiaryEntry key={`${entry.movie.id}:${entry.date}`} entry={entry} />
        ))
      ) : (
        <p className="muted">No diary entries match this filter.</p>
      )}
    </div>
  );
}
