import { useMemo } from "react";
import { ConnectionResult } from "@/components/ConnectionResult";
import { EntityGraph } from "@/components/EntityGraph";
import type { Game } from "@/lib/game";
import type { EntityRef } from "@/lib/types";

export function GameMap({
  game,
  onOpen,
}: {
  game: Game;
  onOpen(ref: EntityRef): void;
}) {
  const path = useMemo(
    () => game.graph.shortestPath(game.start, game.end),
    [game.graph, game.start, game.end],
  );
  return (
    <div className="game-map" data-tour="game-graph">
      <div className="game-result" role="status">
        <h1>{path ? "Connection found!" : "Two films. Find the thread."}</h1>
        <p className="muted">
          {path
            ? "Keep exploring to find another route."
            : "Tap a movie or actor to keep building from there."}
        </p>
        {path && (
          <ConnectionResult graph={game.graph} path={path} onSelect={onOpen} />
        )}
      </div>
      <EntityGraph
        graph={game.graph}
        path={path}
        endpoints={[game.start, game.end]}
        onSelectMovie={(id) => onOpen({ kind: "movie", id })}
        onSelectActor={(id) => onOpen({ kind: "actor", id })}
      />
    </div>
  );
}
