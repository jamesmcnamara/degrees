import { useState } from "react";
import { gameTitle, type Game } from "@/lib/game";
import { useAttempt } from "@/lib/useAttempt";

export function GameStarter({
  game,
  onStart,
  onResume,
}: {
  game: Game | null;
  onStart(start: string, end: string): void;
  onResume(): void;
}) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [error, attempt] = useAttempt();
  return (
    <div className="game-starter" data-tour="game-setup">
      <h1>Meet in the middle.</h1>
      <p className="muted">
        Choose two films. Build your way from either end using the actors and
        movies you remember.
      </p>
      {game && (
        <button type="button" className="btn game-resume" onClick={onResume}>
          Resume {gameTitle(game)}
        </button>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          attempt(() => onStart(start, end));
        }}
      >
        <FilmField
          label="Start film"
          placeholder="A film you know"
          value={start}
          onChange={setStart}
        />
        <FilmField
          label="End film"
          placeholder="A film to connect it to"
          value={end}
          onChange={setEnd}
        />
        {error && (
          <p className="field__error" role="alert">
            {error}
          </p>
        )}
        <button className="btn game-primary" type="submit">
          {game ? "Start a new game" : "Start game"}
        </button>
      </form>
      <p className="muted game-starter__note">
        Your game saves on this device. Library hints are there if you want
        them.
      </p>
    </div>
  );
}

function FilmField({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange(value: string): void;
}) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      <input
        className="field__input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoCapitalize="words"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
      />
    </label>
  );
}
