import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { driver } from "driver.js";
import {
  hasSeenTour,
  markTourSeen,
  pickTour,
  screenFor,
  screens,
} from "@/lib/tours";
import "driver.js/dist/driver.css";

export function Onboarding() {
  const [location] = useLocation();
  // Keyed on the screen, not the URL, so /movie/new -> /movie/:id keeps a running tour.
  const screen = screenFor(location);
  const start = useRef<(() => void) | null>(null);
  const seenThisSession = useRef(new Set<string>());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!screen) return;
    const isSeen = (id: string) =>
      seenThisSession.current.has(id) || hasSeenTour(localStorage, id);
    let picked;
    try {
      picked = pickTour(screens[screen], isSeen);
    } catch {
      setError(
        "Couldn't read tour preferences in this browser. You can still use Help.",
      );
      picked = { tour: screens[screen][0]!, auto: false };
    }
    const { tour } = picked;
    let seen = !picked.auto;
    const instance = driver({
      steps: tour.steps,
      popoverClass: "tour-popover",
      animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      allowClose: true,
      allowPageInteraction: true,
      showProgress: true,
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      closeBtnLabel: "Skip tour",
      skipMissingElement: true,
      stagePadding: 6,
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const launch = () => {
      if (timer !== undefined) clearTimeout(timer);
      if (instance.isActive()) return;
      instance.drive();
      seen = true;
      seenThisSession.current.add(tour.id);
      try {
        markTourSeen(localStorage, tour.id);
        setError(null);
      } catch {
        setError(
          "Couldn't save tour preferences in this browser. Tours may appear again when you reopen the app.",
        );
      }
    };
    start.current = launch;

    const schedule = () => {
      if (timer !== undefined) clearTimeout(timer);
      if (!seen && document.visibilityState === "visible") {
        timer = setTimeout(launch, 450);
      }
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      start.current = null;
      instance.destroy();
    };
  }, [screen]);

  if (!screen) return null;
  return (
    <div className="tour-help">
      <button
        type="button"
        className="btn btn--small"
        onClick={() => start.current?.()}
        aria-label="Help: tour this screen"
        data-tour="help-btn"
      >
        Help
      </button>
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
