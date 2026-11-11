import { useEffect, useMemo, useRef, useState } from "react";
import { discoveries, type Discovery } from "@/lib/game";
import type { Graph } from "@/lib/graph";

export type ReviewIntent = "save" | "leave" | "replace";

interface DiscoveryReviewProps {
  gameGraph: Graph | undefined;
  library: Graph;
  intent: ReviewIntent;
  onFinish(selected: Discovery[]): void;
  onClose(): void;
}

export function DiscoveryReview({
  gameGraph,
  library,
  intent,
  onFinish,
  onClose,
}: DiscoveryReviewProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const items = useMemo(
    () => (gameGraph ? discoveries(gameGraph, library) : []),
    [gameGraph, library],
  );
  const checked = items.filter(({ key }) => selected.has(key));
  const title =
    intent === "leave"
      ? "Leave game?"
      : intent === "replace"
        ? "Start a new game?"
        : "Save discoveries";
  const suffix =
    intent === "leave"
      ? " and leave"
      : intent === "replace"
        ? " and start"
        : "";
  const finish = (connections: Discovery[]) => {
    try {
      onFinish(connections);
    } catch (error) {
      setError(
        `Could not finish saving. ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="game-dialog"
      aria-labelledby="review-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="review-title">{title}</h2>
      <p className="muted">
        {intent === "replace"
          ? "This replaces your saved game. Keep any discoveries you want in your library first."
          : intent === "leave"
            ? "Your game is kept for later. Choose which discoveries to add to your library before you leave."
            : "Add connections to your library. Existing diary entries and notes stay untouched."}
      </p>
      {items.length ? (
        <>
          <p>
            {items.length} new{" "}
            {items.length === 1 ? "connection" : "connections"}
          </p>
          <ul className="discovery-list">
            {items.map((item) => {
              const newNames = [
                !library.findByName("actor", item.actor) && "actor",
                !library.findByName("movie", item.movie) && "movie",
              ].filter(Boolean);
              return (
                <li key={item.key}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selected.has(item.key)}
                      onChange={() =>
                        setSelected(
                          (previous) =>
                            new Set(
                              previous.has(item.key)
                                ? [...previous].filter(
                                    (key) => key !== item.key,
                                  )
                                : [...previous, item.key],
                            ),
                        )
                      }
                    />
                    <span>
                      <strong>{item.actor}</strong> appeared in{" "}
                      <strong>{item.movie}</strong>
                      {newNames.length > 0 && (
                        <small className="muted">
                          Creates {newNames.join(" and ")} in your library
                        </small>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p>No new connections to save.</p>
      )}
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
      <div className="game-dialog__actions">
        {items.length > 0 && (
          <>
            <button
              type="button"
              className="btn game-primary"
              disabled={!checked.length}
              onClick={() => finish(checked)}
            >
              Save selected{checked.length > 0 ? ` (${checked.length})` : ""}
              {suffix}
            </button>
            <button type="button" className="btn" onClick={() => finish(items)}>
              Save all{suffix}
            </button>
          </>
        )}
        {intent !== "save" && (
          <button type="button" className="btn" onClick={() => finish([])}>
            {intent === "leave"
              ? items.length
                ? "Leave without saving discoveries"
                : "Leave game"
              : items.length
                ? "Start without saving discoveries"
                : "Start new game"}
          </button>
        )}
        <button type="button" className="btn" onClick={onClose}>
          {intent === "save" ? "Close" : intent === "leave" ? "Stay" : "Cancel"}
        </button>
      </div>
    </dialog>
  );
}
