import { Link } from "wouter";
import type { GameView } from "@/lib/game";

const TABS = [
  ["build", "Build"],
  ["graph", "Graph"],
] as const;

interface MenuActions {
  onSave(): void;
  onNewGame(): void;
  onLeave(): void;
}

export function GameBar({
  inGame,
  view,
  onView,
  ...actions
}: MenuActions & {
  inGame: boolean;
  view: GameView | "setup";
  onView(view: GameView): void;
}) {
  return (
    <header className="gamebar">
      <strong>Build a connection</strong>
      {inGame ? (
        <GameMenu {...actions} />
      ) : (
        <Link className="appbar__action" href="/">
          Home
        </Link>
      )}
      {inGame && (
        <nav className="game-tabs" aria-label="Game views" data-tour="game-tabs">
          {TABS.map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              aria-current={view === tab ? "page" : undefined}
              onClick={() => onView(tab)}
            >
              {label}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}

function GameMenu({ onSave, onNewGame, onLeave }: MenuActions) {
  const items = [
    ["Save discoveries", onSave],
    ["New game", onNewGame],
    ["Leave game", onLeave],
  ] as const;
  return (
    <details className="appbar__menu" data-tour="game-menu">
      <summary className="appbar__menu-toggle" aria-label="Game menu">
        ⋮
      </summary>
      <div
        className="appbar__menu-panel"
        onClick={(event) => {
          const menu = event.currentTarget.closest("details");
          if (menu) menu.open = false;
        }}
      >
        {items.map(([label, action]) => (
          <button
            key={label}
            type="button"
            className="appbar__menu-action"
            onClick={action}
          >
            {label}
          </button>
        ))}
      </div>
    </details>
  );
}
