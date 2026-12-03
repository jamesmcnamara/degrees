import { Link, Route, Switch, useLocation, useSearch } from "wouter";
import { useHistoryState } from "wouter/use-browser-location";
import { useEffect } from "react";
import { Home } from "./routes/Home";
import { GraphView } from "./routes/GraphView";
import { Diary } from "./routes/Diary";
import { Settings } from "./routes/Settings";
import { GameRoute } from "./routes/Game";
import { OpenMovie } from "./routes/OpenMovie";
import { EntityForm } from "./components/EntityForm";
import { Onboarding } from "./components/Onboarding";
import { ENTITY_CONFIG } from "./lib/entityConfig";
import * as store from "./lib/store";
import { startAutoBackup } from "./lib/backup";
import { useScrollToTopOnFocus } from "./lib/useScrollToTopOnFocus";
import type { EntityKind, Id } from "./lib/types";
import "./index.css";

export function App() {
  const [location] = useLocation();
  useEffect(startAutoBackup, []);
  useScrollToTopOnFocus();

  return (
    <div
      className={`shell${location.startsWith("/game") ? " shell--game" : ""}`}
    >
      <Header />
      <main className="content">
        <Onboarding />
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/diary" component={Diary} />
          <Route path="/graph" component={GraphView} />
          <Route path="/settings" component={Settings} />
          <Route path="/game/:view?" component={GameRoute} />
          <Route path="/open/movie" component={OpenMovie} />
          <Route path="/movie/:id">{(p) => <MovieForm id={p.id!} />}</Route>
          <Route path="/actor/:id">
            {(p) => (
              <EntityForm key={`actor:${p.id}`} kind="actor" id={p.id!} />
            )}
          </Route>
          <Route>
            <p className="muted">Not found.</p>
          </Route>
        </Switch>
      </main>
    </div>
  );
}

function MovieForm({ id }: { id: Id }) {
  const search = useSearch();
  const initialName =
    id === "new"
      ? (new URLSearchParams(search).get("title")?.trim() ?? "")
      : "";
  return (
    <EntityForm
      key={`movie:${id}:${initialName}`}
      kind="movie"
      id={id}
      initialName={initialName}
    />
  );
}

function Header() {
  const [location, navigate] = useLocation();
  const historyState = useHistoryState<{ movieLink?: boolean } | null>();
  const title = titleFor(location);
  const atRoot = location === "/";
  const entityRoute = entityRouteFor(location);

  if (location.startsWith("/game")) return null;

  const removeSubject = () => {
    if (!entityRoute) return;
    store.deleteEntity(entityRoute.kind, entityRoute.id);
    navigate("/");
  };

  return (
    <header className="appbar">
      {atRoot ? (
        <Link href="/" className="appbar__brand">
          Six Degrees
        </Link>
      ) : (
        <button
          type="button"
          className="appbar__back"
          data-tour="back-btn"
          onClick={() => {
            if (historyState?.movieLink || history.length <= 1) {
              navigate("/", { replace: true });
            } else {
              history.back();
            }
          }}
          aria-label="Back"
        >
          ‹ <span>{title}</span>
        </button>
      )}
      {(() => {
        switch (true) {
          case atRoot:
            return <RootBar />;
          case !!entityRoute:
            return (
              <EntityBar
                noun={ENTITY_CONFIG[entityRoute.kind].noun}
                removeSubject={removeSubject}
              />
            );
          case location === "/diary":
            return <DiaryBar />;
          default:
            return null;
        }
      })()}
    </header>
  );
}

const RootBar = () => (
  <nav className="appbar__actions">
    <Link href="/diary" className="appbar__action">
      Diary
    </Link>
    <Link href="/graph" className="appbar__action">
      Play
    </Link>
    <Link href="/settings" className="appbar__action">
      Settings
    </Link>
  </nav>
);

interface EntityBarProps {
  noun: string;
  removeSubject(): void;
}

const EntityBar = ({ noun, removeSubject }: EntityBarProps) => (
  <details className="appbar__menu">
    <summary
      className="appbar__menu-toggle"
      aria-label="Open menu"
      data-tour="menu-toggle"
    >
      ⋮
    </summary>
    <div className="appbar__menu-panel">
      <button
        type="button"
        className="appbar__menu-action appbar__menu-action--danger"
        onClick={removeSubject}
      >
        Delete {noun}
      </button>
    </div>
  </details>
);

const DiaryBar = () => (
  <nav className="appbar__actions">
    <Link href="/movie/new" className="appbar__action" data-tour="diary-add">
      Add New
    </Link>
  </nav>
);

interface EntityRoute {
  kind: EntityKind;
  id: Id;
}

const entityRouteFor = (location: string): EntityRoute | null => {
  for (const kind of ["movie", "actor"] as EntityKind[]) {
    const prefix = `/${kind}/`;
    if (location.startsWith(prefix)) {
      const id = location.slice(prefix.length);
      return id && id !== "new" ? { kind, id } : null;
    }
  }
  return null;
};

const titleFor = (location: string): string => {
  if (location === "/graph") return "Connection";
  if (location === "/diary") return "Diary";
  if (location === "/settings") return "Settings";
  if (location === "/open/movie") return "Open movie";
  for (const kind of ["movie", "actor"] as EntityKind[]) {
    if (location.startsWith(`/${kind}/`)) {
      const id = location.split("/")[2];
      return id === "new"
        ? `New ${ENTITY_CONFIG[kind].noun}`
        : ENTITY_CONFIG[kind].noun;
    }
  }
  return "Home";
};

export default App;
