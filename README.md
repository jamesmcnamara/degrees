# Six Degrees

A mobile-first, offline-capable app for playing "six degrees of separation" with
movies. Add movies (with their cast and viewing diary) and actors (with their
filmography and notes), then open the graph view to find the shortest chain of shared
actors connecting any two films.

Built with Bun + React 19. Library and game data live in `localStorage` as
separate JSON records, and a service worker caches the app shell so it works
fully offline as an installable PWA.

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

The installed app always opens from its cache, even when this server is
running. If the server is reachable, it downloads the new version in the
background and uses it the next time you open the app or reload it. A new
version is used only after every file downloads successfully.

Bun's dev server rejects unconfigured hostnames to prevent DNS rebinding.
With `DEV_HOST`, a development proxy listens on all IPv4 interfaces and accepts
that hostname, localhost, and IP addresses. It forwards requests and hot-reload
WebSockets to Bun on loopback. This avoids binding the public server to the
hostname itself, which can resolve to loopback on the development computer.
Without it, the server listens on all IPv4 interfaces directly; use your
computer's LAN IP address instead of a hostname.

### Deploying to Vercel

The app deploys as a static site, so no server is needed. `bun run build`
writes the bundle, service worker, manifest, and icons to `dist/`, and
[`vercel.json`](vercel.json) tells Vercel to install with Bun, serve `dist/`,
and fall back to `index.html` for app routes. Import the repo in Vercel and keep
the default settings; it picks those up automatically.

## How it works

### Screen tours

[Driver.js](https://driverjs.com/) shows a short, skippable tour on the first
visit to each main screen. **Help** above the screen replays its tour. Closing
or skipping a tour counts as seen, so it does not keep interrupting you.
Tour preferences are local to this browser, separate from library data and
backups. The library and styles are bundled with the app shell, not loaded
from a CDN, so tours work offline too.

Edit the titles, descriptions, and order in
[`src/lib/tours.ts`](src/lib/tours.ts). Each step targets a `data-tour` attribute
on a control or section; add that attribute to the JSX for new targets.
Descriptions support trusted, developer-authored HTML. A step without an
`element` shows a centered message, and missing targets are skipped (for
example, controls not present in an empty screen).

Each screen in `screens` has an ordered list of tours. Every visit to that
screen plays the next tour you haven't seen yet, so a follow-up tour can pick
up when someone comes back from another page. Once they're all seen, Help
replays the last one. Moving between URLs on the same screen (like
`/movie/new` becoming `/movie/<id>` after you type a title) doesn't count as a
new visit and keeps a running tour open.
`tourFor()` maps routes to tours; new and existing movies share one tour,
as do actors, while each game view has its own. Change the version suffix in
`tourStorageKey()` if you intentionally want everyone to see updated tours again.

### Implementation

- **Data model** — a bipartite graph: `movies`, `actors`, and `appearances`
  (an actor in a movie). See [`src/lib/types.ts`](src/lib/types.ts).
- **Pure operations** — all mutations and the BFS pathfinder are pure,
  immutable functions in [`src/lib/graph.ts`](src/lib/graph.ts) (unit-tested in
  `graph.test.ts`).
- **Store** — a tiny `useSyncExternalStore` wrapper that persists to
  localStorage on every change ([`src/lib/store.ts`](src/lib/store.ts)).
  Loading saved data repairs older title-keyed movie records so they can be
  opened, edited, and deleted by ID without losing their diary or cast links.
- **Home lists** — movies, actors, and Graveyard entries render in batches of
  50. "Show more" reveals the next batch; search always covers the full local
  collection and resets the batch size. Sorting and Graveyard membership are
  recalculated only when the library snapshot changes.
- **Forms** — movie and actor forms are the same shared
  [`EntityForm`](src/components/EntityForm.tsx), configured per kind in
  [`src/lib/entityConfig.ts`](src/lib/entityConfig.ts). Adding a related entity
  auto-creates its node; tapping one jumps to its form.
  [`RelatedEntries`](src/components/RelatedEntries.tsx) owns the chips and merge
  confirmation; [dnd-kit](https://dndkit.com/) handles pointer, touch and keyboard
  dragging without visible handles.
  Drag a related entry onto another entry and confirm to combine
  them across the library, keeping the drop target's name. Shared appearances
  are deduplicated, and actor notes and movie diary entries are preserved
  (conflicting text is joined with a blank line). Alternatively, right-click
  or long-press an entry (or use Shift+F10), choose the target, and confirm.
  For keyboard dragging, focus an entry, press Space, move with the arrow keys,
  then press Space to drop or Escape to cancel. Enter still opens the entry.
  The build game reuses the same fields, without diary or actor notes.
  Focused text fields scroll into view without changing their internal scroll
  position; hiding the app cancels pending focus scrolling.
- **Autocomplete** — [`Autocomplete`](src/components/Autocomplete.tsx) reads from
  a pluggable [`SuggestionSource`](src/lib/suggestions.ts). Today it searches
  your own data, matching names and actor notes. `defaultLocalMatchers` holds
  typed matcher lists for actors and movies; extend those lists or pass custom
  lists as the fourth argument to `localSource`. A remote source (e.g. TMDb)
  can be merged in later without touching the components.
- **Graph view** — [`GraphView`](src/routes/GraphView.tsx) and the build game use
  the same Cytoscape renderer ([`EntityGraph`](src/components/EntityGraph.tsx)).
  Movies are rectangles, actors are ovals, and appearances join them. Pick a
  start and end movie to highlight the shortest path and list the actor chain.
  Both views share the same connection summary and movie/actor chain styling.
  Degrees count connecting actors, not every rendered edge. Fit all/route
  controls and a keyboard-accessible entry list provide alternate navigation.
  The bounded force layout runs when graph data changes, not when selecting
  endpoints. The existing finder still supports temporarily excluding entries
  from a route without modifying the library.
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

## Build a connection

Choose **Build a connection** on Home and enter two different films. The game
starts with just those movies. Work from either end using two forms, stacked on
a narrow screen and side by side when there is room. Adding a connection stays
on the current form; tap a related entry to follow it.
Each panel has its own **Back to…** button to retrace the cards you visited,
including jumps from the graph. These navigation stacks are saved with the
game; the starting-film shortcut remains available too.

Play is trust-based: enter any actor or movie without online fact checking.
Names match within their kind, ignoring case and surrounding spaces. Correcting
a name to an existing entry merges their connections; removing a connection
retains the detached entries. The actor-name shortcut "someone from Titanic"
also creates and links Titanic.

Normal autocomplete searches only the game. If the library knows the current
entry by name, an optional hint disclosure reveals its unused connections.
Clicking a hint adds that connection, not its entire library neighborhood.

**Build / Graph** switches views without losing your place. Graph clicks open
the side connected to that node while the starting films are disconnected;
after they connect, clicks open the left/top form. Detached nodes also open
there. Any path counts as a win: the first connection opens the highlighted
graph with confetti (unless reduced motion is enabled). Keep playing afterward;
later paths update without interrupting you.

One game is autosaved under a separate localStorage key and can be resumed from
Home, including offline. Game progress itself is not included in remote backups.
**Save discoveries** lets you select individual new actor/movie connections or
save all of them to the main library. It preserves existing notes and diaries.
Leave/New game actions include this review; skipping discovery saving does not
discard the resumable game when leaving. Replacing a game requires confirmation.
Browser Back and closing the app are not intercepted.

## Routes

- `/` — home: movie & actor lists, add buttons
- `/movie/:id`, `/movie/new` — movie form
- `/open/movie?title=<URL-encoded title>` — cross-app movie link
- `/actor/:id`, `/actor/new` — actor form
- `/diary` — all movie diary entries, newest first
- `/graph` — the connection game
- `/game` — choose two films or replace/resume a saved build game
- `/game/build` — two-panel connection building
- `/game/graph` — current game graph and highlighted route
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
