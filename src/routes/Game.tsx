import confetti from "canvas-confetti";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { DiscoveryReview } from "@/components/DiscoveryReview";
import { GameBar } from "@/components/GameBar";
import { GameMap } from "@/components/GameMap";
import { GamePanel, panelId } from "@/components/GamePanel";
import { GameStarter } from "@/components/GameStarter";
import {
  createGame,
  focusPanel,
  panelForNode,
  type Discovery,
  type Game,
  type GameEdit,
  type GameView,
  type Panel,
} from "@/lib/game";
import { saveGame, updateGame, useGame } from "@/lib/gameStore";
import { saveDiscoveries, useGraph } from "@/lib/store";
import type { EntityRef } from "@/lib/types";
import { useAttempt } from "@/lib/useAttempt";

type Review =
  { intent: "save" | "leave" } | { intent: "replace"; replacement: Game };

const viewAt = (location: string): GameView | "setup" =>
  location === "/game/build"
    ? "build"
    : location === "/game/graph"
      ? "graph"
      : "setup";

function celebrate() {
  const style = getComputedStyle(document.documentElement);
  confetti({
    particleCount: 140,
    spread: 100,
    origin: { y: 0.4 },
    colors: ["--text", "--accent", "--accent-2"].map((name) =>
      style.getPropertyValue(name).trim(),
    ),
    disableForReducedMotion: true,
  });
}

function revealPanel(panel: Panel) {
  const element = document.getElementById(panelId(panel));
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block: "start" });
}

export function GameRoute() {
  const { game, error: loadError } = useGame();
  const library = useGraph();
  const [location, navigate] = useLocation();
  const view = viewAt(location);
  const [error, attempt] = useAttempt();
  const [review, setReview] = useState<Review | null>(null);

  useEffect(() => {
    if (!game && view !== "setup") navigate("/game", { replace: true });
    else if (game && view !== "setup" && view !== game.view)
      attempt(() => saveGame({ ...game, view }));
  }, [game, view, navigate, attempt]);

  const showScreen = (path: string, replace = false) => {
    navigate(path, { replace });
    requestAnimationFrame(() => window.scrollTo(0, 0));
  };
  const openView = (next: GameView) => showScreen(`/game/${next}`);
  const update = (edit: GameEdit) => {
    if (updateGame(edit).firstWin) {
      celebrate();
      showScreen("/game/graph", true);
    }
  };
  const openNode = (current: Game, ref: EntityRef) =>
    attempt(() => {
      const panel = panelForNode(current, ref);
      updateGame((latest) => focusPanel(latest, panel, ref));
      showScreen("/game/build");
      requestAnimationFrame(() => revealPanel(panel));
    });
  const start = (startName: string, endName: string) => {
    const replacement = createGame(startName, endName);
    if (game || loadError) setReview({ intent: "replace", replacement });
    else {
      saveGame(replacement);
      showScreen("/game/build");
    }
  };
  const finishReview = (selected: Discovery[]) => {
    if (selected.length) saveDiscoveries(selected);
    if (review?.intent === "replace") {
      saveGame(review.replacement);
      showScreen("/game/build");
    } else if (review?.intent === "leave") showScreen("/");
    setReview(null);
  };

  return (
    <div className="game">
      <GameBar
        inGame={!!game}
        view={view}
        onView={openView}
        onSave={() => setReview({ intent: "save" })}
        onNewGame={() => showScreen("/game")}
        onLeave={() => setReview({ intent: "leave" })}
      />
      {(error || loadError) && (
        <p className="game-error" role="alert">
          {error || loadError}
        </p>
      )}
      <div hidden={view !== "setup"}>
        <GameStarter
          game={game}
          onStart={start}
          onResume={() => game && openView(game.view)}
        />
      </div>
      {game && (
        <>
          <div className="game-panels" data-tour="game-panels" hidden={view !== "build"}>
            {([0, 1] as const).map((panel) => (
              <GamePanel
                key={panel}
                game={game}
                library={library}
                panel={panel}
                update={update}
              />
            ))}
          </div>
          {view === "graph" && (
            <GameMap game={game} onOpen={(ref) => openNode(game, ref)} />
          )}
        </>
      )}
      {review && (
        <DiscoveryReview
          gameGraph={game?.graph}
          library={library}
          intent={review.intent}
          onFinish={finishReview}
          onClose={() => setReview(null)}
        />
      )}
    </div>
  );
}
