import type { MovieFilter } from "@/lib/movieFilter";

interface MovieFilterSelectProps {
  value: MovieFilter;
  onChange(value: MovieFilter): void;
}

export function MovieFilterSelect({ value, onChange }: MovieFilterSelectProps) {
  return (
    <select
      className="field__input"
      aria-label="Filter by title type"
      value={value}
      onChange={(event) => {
        const next = event.target.value;
        if (next === "all" || next === "movies" || next === "tv")
          onChange(next);
      }}
    >
      <option value="all">Movies and TV</option>
      <option value="movies">Movies only</option>
      <option value="tv">TV only</option>
    </select>
  );
}
