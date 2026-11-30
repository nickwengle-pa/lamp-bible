"use client";

import { useEffect, useState } from "react";

/**
 * The current local date, refreshed after midnight and whenever the app comes
 * back to the foreground, so "today" is right in a tab left open overnight.
 * Returns null until mounted (the server cannot know the reader's time zone).
 */
export function useLocalClock(): Date | null {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const current = new Date();
      setNow((prev) =>
        prev && prev.toDateString() === current.toDateString() ? prev : current
      );
      const nextMidnight = new Date(
        current.getFullYear(),
        current.getMonth(),
        current.getDate() + 1,
        0,
        0,
        5
      );
      if (timer) clearTimeout(timer);
      timer = setTimeout(tick, Math.max(1000, nextMidnight.getTime() - current.getTime()));
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return now;
}
