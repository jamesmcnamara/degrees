import { useMemo, useState } from "react";
import { EntityFields } from "@/components/EntityForm";
import type { Graph } from "@/lib/graph";
import {
  addConnection,
  backPanel,
  entityName,
  focusPanel,
  hints,
  removeConnection,
  renameInGame,
  type Game,
  type GameEdit,
  type Panel,
} from "@/lib/game";
import { useAttempt } from "@/lib/useAttempt";
import { entityKey, otherKind, type EntityRef } from "@/lib/types";

export const panelId = (panel: Panel) => `game-panel-${panel}`;

type Edit = (change: GameEdit) => boolean;

export function GamePanel({
  game,
  library,
  panel,
  update,
}: {
  game: Game;
  library: Graph;
  panel: Panel;
  update(change: GameEdit): void;
}) {
  const [error, attempt] = useAttempt();
  const edit: Edit = (change) => attempt(() => update(change));
  const root = panel === 0 ? game.start : game.end;
  const previous = game.history[panel].at(-1);
  return (
    <section
      id={panelId(panel)}
      className="game-panel"
      tabIndex={-1}
      aria-label={panel === 0 ? "Start side" : "End side"}
    >
      <header className="game-panel__header">
        <span>{panel === 0 ? "Start film" : "End film"}</span>
        <button
          type="button"
          onClick={() =>
            edit((current) =>
              focusPanel(current, panel, { kind: "movie", id: root }),
            )
          }
        >
          {game.graph.movies[root]?.name}
        </button>
        {previous && (
          <button
            type="button"
            className="game-panel__back"
            onClick={() => edit((current) => backPanel(current, panel))}
          >
            ← Back to {entityName(game.graph, previous)}
          </button>
        )}
      </header>
      {error && (
        <p className="game-error" role="alert">
          {error}
        </p>
      )}
      <PanelFields
        key={entityKey(game.panels[panel])}
        game={game}
        library={library}
        panel={panel}
        edit={edit}
      />
    </section>
  );
}

function PanelFields({
  game,
  library,
  panel,
  edit,
}: {
  game: Game;
  library: Graph;
  panel: Panel;
  edit: Edit;
}) {
  const ref = game.panels[panel];
  const savedName = entityName(game.graph, ref);
  const [draft, setDraft] = useState<string | null>(null);
  const rename = () => {
    if (draft === null) return true;
    const renamed = edit((current) =>
      renameInGame(current, current.panels[panel], draft),
    );
    if (renamed) setDraft(null);
    return renamed;
  };
  const add = (name: string) =>
    rename() &&
    edit((current) => addConnection(current, current.panels[panel], name));

  return (
    <EntityFields
      graph={game.graph}
      kind={ref.kind}
      id={ref.id}
      name={draft ?? savedName}
      searchNotes={false}
      onNameChange={setDraft}
      onNameBlur={rename}
      onAdd={({ label }) => add(label)}
      onRemove={(id) =>
        edit((current) => removeConnection(current, current.panels[panel], id))
      }
      onNavigate={(id) =>
        edit((current) =>
          focusPanel(current, panel, { kind: otherKind(ref.kind), id }),
        )
      }
    >
      <LibraryHints
        key={savedName}
        library={library}
        game={game.graph}
        entity={ref}
        onAdd={add}
      />
    </EntityFields>
  );
}

function LibraryHints({
  library,
  game,
  entity,
  onAdd,
}: {
  library: Graph;
  game: Graph;
  entity: EntityRef;
  onAdd(name: string): void;
}) {
  const names = useMemo(
    () => hints(library, game, entity),
    [library, game, entity],
  );
  if (!names.length) return null;
  return (
    <details className="game-hints">
      <summary>
        {entity.kind === "movie"
          ? "Oh you know who's in that?"
          : "Oh you know what they're in?"}
      </summary>
      <p className="muted">From your library. Tap to add a connection.</p>
      <ul>
        {names.map((name) => (
          <li key={name}>
            <button type="button" onClick={() => onAdd(name)}>
              <span>{name}</span>
              <span aria-hidden="true">+</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
