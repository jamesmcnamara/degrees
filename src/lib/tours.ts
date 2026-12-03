import type { DriveStep } from "driver.js";

export interface Tour {
  id: string;
  steps: DriveStep[];
}

const step = (
  target: string,
  title: string,
  description: string,
): DriveStep => ({
  element: `[data-tour="${target}"]`,
  popover: { title, description },
});

export const tours = {
  home: {
    id: "home",
    steps: [
      step(
        "help-btn",
        "Hi, Laura!",
        "Yeah that's right. I'm talking to you. Welcome to Six Degrees, my personal movie note-taking app! This is a lil onboarding flow to show you all the weird, unexplained nooks and crannies in the app. You can hit the X to skip the tour at any time, and you can also hit this Help button on any page to restart it if you forget something.",
      ),
      step(
        "find-connection",
        "Offline and feelin' fine.",
        "This app is entirely offline. It doesn't use IMDb or anything to populate its database. It's all up to you to fill it in. But honestly that's the fun part! I usually have this open when I'm watching something and add actors as I recognize them. Also fully offline means I can play the 6 degrees game when I don't have WiFi (like when I'm hiking or flying)",
      ),
      step(
        "movie-list",
        "Let's try it out!",
        "If you're still interested in this silly app, let's try it out! Click Add, s’il vous plaît.",
      ),
    ],
  },
  homeRedux: {
    id: "home-redux",
    steps: [
      step(
        "find-connection",
        "Hi again!",
        "Now you should have your sea legs a bit, but there's still a bunch of random little features in here.",
      ),
      step(
        "find-connection",
        "Six Degrees of Kevin Bacon",
        "Probably the most interesting feature is the eponymous game. It uses your movie graph to find the shortest connection between two movies. Some would say that 'completely defeats the purpose of the game', but what do they know? We have computers.",
      ),
      step(
        "build-connection",
        "Baconator",
        "While the above \"game\" finds connections between movies, this version is much more like actually playing the game. Unfortunately it's 100% designed for my crazy folding phone so I imagine it'd be really unpleasant on a normal phone. But if you ever get an iPhone Duo, try this shit out.",
      ),
      step(
        "build-connection",
        "That's it!",
        "It's pretty simple. You might stumble across more onboarding as you nav around, but it's not a very sophisticated app. I think you got it.",
      ),
      step(
        "build-connection",
        "Oh! One last thing",
        "I prefer to install my apps natively instead of using them as a website. On Android, I can do this in Chrome by selecting 'Install and create shortcut' from the Chrome settings menu. Not sure if that works on iOS, but it's worth a shot!",
      ),
    ],
  },
  movie: {
    id: "movie",
    steps: [
      step(
        "entity-name",
        "Add a movie",
        "Pick a movie where you can name a few people in it. How about The Imitation Game?",
      ),
      step(
        "entity-related",
        "Add the cast",
        "Now let's add some people. Isn't 'Bendersnack Cumbersnoot' in this movie? Oh and 'Kiera Knightley'! Type in their names and press Enter (or touch '+ Add &lt;name&gt;' from the autocomplete menu)",
      ),
      step(
        "entity-related",
        "Fill out their movies",
        "What movies are they in? Let's click on Cumbersnoot and add some of their movies.",
      ),
    ],
  },
  movieRedux: {
    id: "movie-redux",
    steps: [
      step(
        "entity-related",
        "One more hack",
        "Something that I often do is add an actor by role, like 'Douchey Guy From Leap Year'. I do this so much that if a name contains 'From', I automatically add whatever follows to that actor's filmography. Try it now! Or don't. I'm not a cop.",
      ),
      step(
        "menu-toggle",
        "Wait I don't want this shit...",
        "If you ever want to get rid of an entity, open the menu and select the delete action.",
      ),
    ],
  },
  actor: {
    id: "actor",
    steps: [
      step(
        "entity-name",
        "Name your actor",
        "I often put the name I think of them as or a role I remember (like Bendersnack Cumbersnoot or Khan from Star Trek).",
      ),
      step(
        "entity-related",
        "Add their movies",
        "Here you can add movies that this actor has appeared in. New movie pages will be created automatically.",
      ),
      step(
        "actor-notes",
        "Leave a clue",
        "Add notes to help you remember this actor. This text is included in the autocomplete lookup, so if I put \"Benedict Cumberbatch\" here, this page will get suggested when I search for 'bene' or 'cumber'.",
      ),
      step(
        "back-btn",
        "Back to the movie",
        "Once your done, tap the back button to return to the movie.",
      ),
    ],
  },
  finder: {
    id: "finder",
    steps: [
      step(
        "movie-picker",
        "Choose two films",
        "Pick Start and End movies from your library. If there are no suggestions yet, add movies and their cast from Home first.",
      ),
      step(
        "finder-graph",
        "Follow the connection",
        "Movies are rectangles and actors are ovals. The shortest route is highlighted when the films connect. Each connecting actor counts as one degree.",
      ),
      {
        popover: {
          title: "Try another route",
          description:
            "Once a chain is shown, tap an entry in the connection result to temporarily exclude it. Reset graph restores the full library; exclusions never delete your saved data.",
        },
      },
    ],
  },
  setup: {
    id: "game-setup",
    steps: [
      step(
        "game-setup",
        "Pick your challenge",
        "Enter two different films. You do not need to add them to your library first. Build a chain from either end using what you remember.",
      ),
      {
        popover: {
          title: "Your game stays here",
          description:
            "One game is saved on this device and can be resumed from Home. Starting a replacement game asks for confirmation. Playing works offline.",
        },
      },
    ],
  },
  build: {
    id: "game-build",
    steps: [
      step(
        "game-panels",
        "Meet in the middle",
        "Each panel starts from one end of the chain. Add actors to movies and movies to actors, then tap a connection to keep building. Use each panel's Back button to retrace your steps.",
      ),
      step(
        "game-tabs",
        "See the whole chain",
        "Switch between Build and Graph without losing your place. The first connection opens the highlighted graph automatically.",
      ),
      step(
        "game-menu",
        "Keep your discoveries",
        "Open this menu and choose Save discoveries to copy selected connections into your library. Your game autosaves separately and is not included in remote backups.",
      ),
    ],
  },
  gameGraph: {
    id: "game-graph",
    steps: [
      step(
        "game-graph",
        "Explore your chain",
        "Tap a movie or actor to return to its Build panel. The highlighted path connects your starting films; you can keep playing after finding a connection.",
      ),
      step(
        "game-tabs",
        "Back to building",
        "Switch to Build to add more connections. Both views share the same saved game.",
      ),
      step(
        "game-menu",
        "Save to your library",
        "Choose Save discoveries from this menu to keep new connections in your main library.",
      ),
    ],
  },
  settings: {
    id: "settings",
    steps: [
      step(
        "backup-config",
        "Backup is optional",
        "I HIGHLY doubt you wanna set this up, but since I write such extensive diaries, I was worried about losing this data if I lost my phone or something. And since I have free GitHub storage, I added this. You COULD do it if you wanted, but I just don't think it's worth it.",
      ),
    ],
  },
} satisfies Record<string, Tour>;

// Each screen plays its tours in order, one per visit. Add a tour to a list to
// show it the next time someone comes back to that screen.
export const screens = {
  home: [tours.home, tours.homeRedux],
  movie: [tours.movie, tours.movieRedux],
  actor: [tours.actor],
  finder: [tours.finder],
  settings: [tours.settings],
  setup: [tours.setup],
  build: [tours.build],
  gameGraph: [tours.gameGraph],
} satisfies Record<string, Tour[]>;

export type ScreenId = keyof typeof screens;

export function screenFor(path: string): ScreenId | undefined {
  if (/^\/movie\/[^/]+$/.test(path)) return "movie";
  if (/^\/actor\/[^/]+$/.test(path)) return "actor";
  switch (path) {
    case "/":
      return "home";
    case "/graph":
      return "finder";
    case "/settings":
      return "settings";
    case "/game":
      return "setup";
    case "/game/build":
      return "build";
    case "/game/graph":
      return "gameGraph";
    default:
      return undefined;
  }
}

// The first unseen tour plays automatically; once all are seen, Help replays the last one.
export function pickTour(list: Tour[], seen: (id: string) => boolean) {
  const next = list.find((tour) => !seen(tour.id));
  return { tour: next ?? list[list.length - 1]!, auto: next !== undefined };
}

export const tourStorageKey = (id: string) => `six-degrees:tour:${id}:v1`;

export function hasSeenTour(storage: Pick<Storage, "getItem">, id: string) {
  return storage.getItem(tourStorageKey(id)) === "seen";
}

export function markTourSeen(storage: Pick<Storage, "setItem">, id: string) {
  storage.setItem(tourStorageKey(id), "seen");
}
