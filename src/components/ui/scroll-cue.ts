"use client";

import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";

/* When a card's screen plays. One card plays at a time, the one being looked at: a card that's been scrolled to where
   it's read (the band below) plays its take from the start and loops, and every other card rests, holding its take's
   first moment, dimmed (RESTING_CLASS). Of two cards in the band, the one whose middle is nearer FOCUS_LINE plays. The
   one playing carries on while it's on screen and no other card is in the band, so reading the text under it doesn't
   stop it; it rests once another card has the band, or once it has left the screen, and coming back to it plays it from
   the start again. A card that slides out of its carousel counts as gone: the carousel clips it. While the lightbox is
   open its copy is the one being watched, and nothing on the page changes until it closes.

   What's shared is the moment the take started (Date.now()), under a key (the page's src, or a name for a pair taking
   turns), so the card and its lightbox copy show the same frame: the copy opens on whatever the card shows, and starts
   the take itself if the card hadn't. The page is told the moment ("proto:cue") and finds its place in the take from
   it, as it used to from the wall clock's own beat. A card with a take of its own (grill-push-demo.tsx's move) joins in
   with usePlayer and is told when to play and when to rest. */

// Where the card has to be for its take to start: half of it on screen above the bottom 10% of the viewport — come most
// of the way onto the screen, its top about two thirds of the way down. (Or that band nearly full of it, for a card
// taller than half fits in.) It was 60% of it above the bottom 35%, its middle a little below the middle of the screen,
// so a card that had come wholly onto the screen low down sat resting until it was scrolled halfway up (2026-12-19
// "스크롤 때 플레이 하는거 플레이 영역 좀더 넉넉하게", "플레이 가능한 스크롤 위치").
export const PLAY_BAND: IntersectionObserverInit = { rootMargin: "0px 0px -10% 0px", threshold: [0, 0.2, 0.4, 0.5, 0.6, 0.7, 0.8, 1] };
export const inPlayBand = (e: IntersectionObserverEntry) =>
  e.intersectionRatio >= 0.5 || (!!e.rootBounds && e.intersectionRect.height >= e.rootBounds.height * 0.9);

// A resting card, marked data-resting, at 60% (as a page waiting for its turn is, live-prototype.tsx), easing back as
// its turn comes. Marked only once it's showing, so a card still loading has the same skeleton as any other. A lightbox
// copy never rests, and doesn't ease on opening.
export const RESTING_CLASS =
  "transition-opacity duration-300 ease-out data-[resting]:opacity-60 [[data-lightbox-live]_&]:opacity-100! [[data-lightbox-live]_&]:transition-none";

/* ---------- the takes' starts ---------- */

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

/* ---------- one at a time ---------- */

type Player = { el: HTMLElement; key: string; inBand: boolean; onScreen: boolean; play: (on: boolean) => void };
const players = new Set<Player>();
let playing: Player | null = null;

// Where a card is looked at, as a share of the viewport's height from the top: the one whose middle is nearest it plays.
// The middle of the screen: at 0.4, on a phone, where the cards come one under another, a card that had come wholly
// onto the screen under the one playing waited, dimmed, until it was scrolled nearly halfway up; now it takes over
// about as it comes wholly on (2026-12-19 "플레이 가능한 스크롤 위치").
const FOCUS_LINE = 0.5;
// How much nearer that line another card in the band has to be to take over, so a scroll that stops between two
// doesn't flip them back and forth.
const HANDOVER_PX = 32;

const distance = (p: Player) => {
  const r = p.el.getBoundingClientRect();
  return Math.abs(r.top + r.height / 2 - innerHeight * FOCUS_LINE) + Math.abs(r.left + r.width / 2 - innerWidth / 2);
};

let lightboxTimer: ReturnType<typeof setTimeout> | undefined;

function choose() {
  clearTimeout(lightboxTimer);
  if (document.querySelector("[data-lightbox-live]")) {
    lightboxTimer = setTimeout(choose, 300);
    return;
  }
  let next = playing && players.has(playing) && playing.onScreen ? playing : null;
  let best: Player | null = null;
  let bestDistance = Infinity;
  for (const p of players) {
    if (!p.inBand || !p.onScreen) continue;
    const d = distance(p);
    if (d < bestDistance) {
      best = p;
      bestDistance = d;
    }
  }
  if (best && best !== next && (!next || !next.inBand || distance(next) - bestDistance > HANDOVER_PX)) next = best;
  playing = next;
  // Cards on the same take (a key) play and rest together.
  for (const p of players) p.play(!!next && p.key === next.key);
}

// Scrolling only matters while two cards are in the band; a card coming into it or going off screen is seen by its own
// observers.
let frame = 0;
const onScroll = () => {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    let inBand = 0;
    for (const p of players) if (p.inBand && p.onScreen) inBand++;
    if (inBand > 1) choose();
  });
};

/* The card at `ref` takes its turn under `key` once `active` (it's showing): `play(true)` when it's the one to play,
   `play(false)` when it's to rest, both more than once over. A lightbox copy doesn't take turns; it holds the page as
   it is until the lightbox closes. */
export function usePlayer(ref: RefObject<HTMLElement | null>, key: string, active: boolean, play: (on: boolean) => void) {
  const playRef = useRef(play);
  useEffect(() => {
    playRef.current = play;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.closest("[data-lightbox-live]")) {
      choose();
      return;
    }
    if (!active) return;
    const p: Player = { el, key, inBand: false, onScreen: false, play: (on) => playRef.current(on) };
    const band = new IntersectionObserver(([e]) => {
      p.inBand = inPlayBand(e);
      choose();
    }, PLAY_BAND);
    const seen = new IntersectionObserver(([e]) => {
      p.onScreen = e.isIntersecting;
      choose();
    });
    if (!players.size) {
      addEventListener("scroll", onScroll, { passive: true });
      addEventListener("resize", onScroll);
    }
    players.add(p);
    band.observe(el);
    seen.observe(el);
    return () => {
      band.disconnect();
      seen.disconnect();
      players.delete(p);
      if (!players.size) {
        removeEventListener("scroll", onScroll);
        removeEventListener("resize", onScroll);
      }
      p.play(false);
      if (playing === p) {
        playing = null;
        choose();
      }
    };
  }, [ref, key, active]);
}

/* The moment `key`'s take started, or null while it rests on its first moment. With `ready` (the page is showing), the
   card at `ref` takes its turn to play it; the lightbox's copy (inside [data-lightbox-live]) only starts it, if the card
   hadn't. */
export function useScrollCue(ref: RefObject<HTMLElement | null>, key: string, ready: boolean): number | null {
  const start = useSyncExternalStore(
    subscribe,
    () => getCueStart(key),
    () => null
  );

  usePlayer(ref, key, ready, (on) => {
    if (!on) setCueStart(key, null);
    else if (getCueStart(key) === null) setCueStart(key, Date.now());
  });

  useEffect(() => {
    const el = ref.current;
    if (el && ready && el.closest("[data-lightbox-live]") && getCueStart(key) === null) setCueStart(key, Date.now());
  }, [ref, key, ready]);

  return start;
}
