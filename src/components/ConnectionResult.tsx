import type { Graph, PathResult } from "@/lib/graph";
import type { EntityRef } from "@/lib/types";

interface ConnectionResultProps {
  graph: Graph;
  path: PathResult | null;
  onSelect(ref: EntityRef): void;
}

export function ConnectionResult({
  graph,
  path,
  onSelect,
}: ConnectionResultProps) {
  if (!path) {
    return (
      <div className="result result--none">No connection found (yet).</div>
    );
  }

  const degrees = path.actors.length;
  return (
    <div className="result">
      <div className="result__degrees">
        {degrees} {degrees === 1 ? "degree" : "degrees"} of separation
      </div>
      <div className="chain" role="group" aria-label="Connecting route">
        {path.movies.map((movieId, i) => (
          <span key={movieId} className="chain__step">
            <button
              type="button"
              className="chain__movie"
              onClick={() => onSelect({ kind: "movie", id: movieId })}
            >
              {graph.movies[movieId]?.name}
            </button>
            {i < path.actors.length && (
              <button
                type="button"
                className="chain__actor"
                onClick={() =>
                  onSelect({ kind: "actor", id: path.actors[i]! })
                }
              >
                ↓ {graph.actors[path.actors[i]!]?.name}
              </button>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
