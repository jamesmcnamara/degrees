import { useSyncExternalStore } from "react";
import { GAME_STORAGE_KEY } from "./constants";
import { parseGame, type Game, type GameEdit } from "./game";

interface GameSnapshot {
  game: Game | null;
  error: string | null;
}

const load = (): GameSnapshot => {
  try {
    const raw =
      typeof localStorage === "undefined"
        ? null
        : localStorage.getItem(GAME_STORAGE_KEY);
    return { game: raw ? parseGame(raw) : null, error: null };
  } catch (error) {
    return {
      game: null,
      error: `Could not load your game. ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

let snapshot = load();
const listeners = new Set<() => void>();
export const getGameSnapshot = () => snapshot;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useGame = () =>
  useSyncExternalStore(subscribe, getGameSnapshot, getGameSnapshot);

export function persistGame(
  game: Game,
  storage: Pick<Storage, "setItem">,
): void {
  try {
    storage.setItem(GAME_STORAGE_KEY, JSON.stringify({ version: 1, ...game }));
  } catch {
    throw new Error(
      "Could not save your game on this device. Allow site storage or free some space, then try again.",
    );
  }
}

export function saveGame(game: Game): void {
  persistGame(game, localStorage);
  snapshot = { game, error: null };
  listeners.forEach((listener) => listener());
}

export function updateGame(edit: GameEdit): { firstWin: boolean } {
  const previous = snapshot.game;
  if (!previous) throw new Error("Open or start a game first.");
  const next = edit(previous);
  saveGame(next);
  return { firstWin: !previous.hasWon && next.hasWon };
}
