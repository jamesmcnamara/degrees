# Six Degrees

A mobile-first, offline-capable app for playing "six degrees of separation" with
movies. Add movies (with their cast and viewing diary) and actors (with their
filmography and notes), then open the graph view to find the shortest chain of shared
actors connecting any two films.

Built with Bun + React 19. All data lives in `localStorage` (a single JSON
blob), and a service worker caches the app shell so it works fully offline as an
installable PWA.

## Getting started

```bash
bun install
bun dev      # http://localhost:3001 with hot reload
bun start    # production server
bun test     # unit tests for the graph logic
```

### Development on your phone

For HTTPS and service worker support, generate a certificate covering the
hostname you open on your phone, then start the server with that hostname:

```bash
bun run cert p0wd43vp2t.local
DEV_HOST=p0wd43vp2t.local bun dev
```

Open `https://p0wd43vp2t.local:3001` on your phone. Replace the hostname in
both commands with your computer's network name. The certificate must be
trusted on your phone.

Bun's dev server rejects unconfigured hostnames to prevent DNS rebinding.
With `DEV_HOST`, a development proxy listens on all IPv4 interfaces and accepts
that hostname, localhost, and IP addresses. It forwards requests and hot-reload
WebSockets to Bun on loopback. This avoids binding the public server to the
hostname itself, which can resolve to loopback on the development computer.
Without it, the server listens on all IPv4 interfaces directly; use your
computer's LAN IP address instead of a hostname.

## How it works

- **Data model** — a bipartite graph: `movies`, `actors`, and `appearances`
  (an actor in a movie). See [`src/lib/types.ts`](src/lib/types.ts).
- **Pure operations** — all mutations and the BFS pathfinder are pure,
  immutable functions in [`src/lib/graph.ts`](src/lib/graph.ts) (unit-tested in
  `graph.test.ts`).
- **Store** — a tiny `useSyncExternalStore` wrapper that persists to
  localStorage on every change ([`src/lib/store.ts`](src/lib/store.ts)).
  Loading saved data repairs older title-keyed movie records so they can be
  opened, edited, and deleted by ID without losing their diary or cast links.
- **Forms** — movie and actor forms are the same shared
  [`EntityForm`](src/components/EntityForm.tsx), configured per kind in
  [`src/lib/entityConfig.ts`](src/lib/entityConfig.ts). Adding a related entity
  auto-creates its node; tapping one jumps to its form.
  Focused text fields scroll into view without changing their internal scroll
  position; hiding the app cancels pending focus scrolling.
- **Autocomplete** — [`Autocomplete`](src/components/Autocomplete.tsx) reads from
  a pluggable [`SuggestionSource`](src/lib/suggestions.ts). Today it searches
  your own data, matching names and actor notes. `defaultLocalMatchers` holds
  typed matcher lists for actors and movies; extend those lists or pass custom
  lists as the fourth argument to `localSource`. A remote source (e.g. TMDb)
  can be merged in later without touching the components.
- **Graph view** — [`GraphView`](src/routes/GraphView.tsx) projects the bipartite
  graph onto movies (linked when they share an actor) and renders it with
  Cytoscape ([`MovieGraph`](src/components/MovieGraph.tsx)). Pick a start and end
  movie to highlight the shortest path and list the actor chain. The force
  layout runs in small batches with a 250-iteration limit. Edges are straight,
  with actor labels shown only along the highlighted path.
- **Remote backup** — optional, opt-in backup of the localStorage blob to a
  private GitHub Gist ([`src/lib/gist.ts`](src/lib/gist.ts),
  [`src/lib/backup.ts`](src/lib/backup.ts)). Configure it from `/settings`
  with a fine-grained personal access token scoped to **"Gists: read and
  write"** and either an existing gist ID or let it create one. Backups run
  automatically while the app is open and online (and can be triggered
  manually), storing one file per month (`backup-YYYY-MM.json`) and skipping
  the upload when nothing changed. A "Restore latest backup" button pulls
  the newest file back down, e.g. onto a fresh device. The token is kept in
  localStorage in plaintext, which is an acceptable trade-off for a personal
  project but worth knowing.
  Backup uploads and restores check that JSON loads as a graph with movies or
  actors before writing, without validating individual fields. Empty or
  unreadable backups leave existing backups and local data untouched.
  To recover a saved revision, use **Restore from a backup file** in Settings,
  select the JSON file, and confirm the movie and actor counts. File restores
  stay local and do not require a GitHub token.

## Routes

- `/` — home: movie & actor lists, add buttons
- `/movie/:id`, `/movie/new` — movie form
- `/open/movie?title=<URL-encoded title>` — cross-app movie link
- `/actor/:id`, `/actor/new` — actor form
- `/diary` — all movie diary entries, newest first
- `/graph` — the connection game
- `/settings` — configure remote Gist backup, trigger manual backup/restore

### Cross-app movie links

Shortlist (or another app) can link to the deployed Six Degrees HTTPS origin
at `/open/movie?title=...`. Build the query with `URLSearchParams({ title })`
so characters such as `&`, `+`, `#`, and `%` are encoded correctly.
For example: `https://<six-degrees-host>/open/movie?title=Alien`.

The title is matched against this device's local movies using
`Graph.findByName("movie", title)` (case-insensitive, ignoring surrounding
whitespace). A match replaces the link route with `/movie/:id`; otherwise it
opens `/movie/new?title=...` with the trimmed title prefilled. Missing or blank
titles show an error without changing data.

Landing, focusing, or blurring an unchanged prefilled title does not save it.
Editing the title and leaving the field, adding cast, or writing a diary entry
saves through the existing form behavior. The app's Back button on a movie-link
landing returns to Home, including after saving, rather than reopening the
redirect or leaving the app. Other in-app navigation retains normal Back behavior.
Links work offline after the app shell has been cached, using only local data;
first-ever visits still need a connection. Installed-PWA link handoff depends
on the browser and OS and needs testing on the target phone.
