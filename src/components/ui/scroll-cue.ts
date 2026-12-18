"use client";

import { useEffect, useSyncExternalStore, type RefObject } from "react";

/* When a card's screen plays. A prototype on a card (live-prototype.tsx) holds its take's first moment until the card
   has been scrolled to where it's read, then plays it from the start and loops; once the card has left the screen
   entirely it goes back to that first moment, so coming back to it plays it from the start again. A card that slides
   out of its carousel counts as gone: the carousel clips it.

   What's shared is the moment the take started (Date.now()), under a key (the page's src, or a name for a pair taking
   turns), so the card and its lightbox copy show the same frame: the copy opens on whatever the card shows, and starts
   the take itself if the card hadn't. The page is told the moment ("proto:cue") and finds its place in the take from
   it, as it used to from the wall clock's own beat. */

// Where the card has to be for its take to start: 60% of it on screen above the bottom 35% of the viewport — its middle
// a little below the middle of the screen, where it's being looked at rather than scrolled past. (Or that band nearly
// full of it, for a card taller than 60% fits in.)
export const PLAY_BAND: IntersectionObserverInit = { rootMargin: "0px 0px -35% 0px", threshold: [0, 0.2, 0.4, 0.5, 0.6, 0.7, 0.8, 1] };
export const inPlayBand = (e: IntersectionObserverEntry) =>
  e.intersectionRatio >= 0.6 || (!!e.rootBounds && e.intersectionRect.height >= e.rootBounds.height * 0.9);

const starts = new Map<string, number>();
const listeners = new Set<() => void>();

export const getCueStart = (key: string) => starts.get(key) ?? null;

export function setCueStart(key: string, start: number | null) {
  if (getCueStart(key) === start) return;
  if (start === null) starts.delete(key);
  else starts.set(key, start);
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/* The moment `key`'s take started, or null while it holds its first moment. With `ready` (the page is showing), the
   card at `ref` starts it once it's in the band and sets it back once it's off screen; the lightbox's copy (inside
   [data-lightbox-live]) only starts it, if the card hadn't. */
export function useScrollCue(ref: RefObject<HTMLElement | null>, key: string, ready: boolean): number | null {
  const start = useSyncExternalStore(
    subscribe,
    () => getCueStart(key),
    () => null
  );

  useEffect(() => {
    const el = ref.current;
    if (!el || !ready) return;
    if (el.closest("[data-lightbox-live]")) {
      if (getCueStart(key) === null) setCueStart(key, Date.now());
      return;
    }
    const band = new IntersectionObserver(([e]) => {
      if (inPlayBand(e) && getCueStart(key) === null) setCueStart(key, Date.now());
    }, PLAY_BAND);
    const away = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) setCueStart(key, null);
    });
    band.observe(el);
    away.observe(el);
    return () => {
      band.disconnect();
      away.disconnect();
    };
  }, [ref, key, ready]);

  return start;
}
