"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { RESTING_CLASS, useScrollCue } from "./scroll-cue";

/* Live prototypes sharing one card (recipe-select-demo.tsx). Each page is
   framed into the whole card, one over the other, so all measure against the card; no layer takes
   the pointer, which leaves the screens under it to their own iframes.

   Their pages (?turns) take turns rather than playing at once: each posts its take's length, and
   once all are in, each is told its turn in a cycle as long as them all, in the order they're given
   here, and when the cycle started. It starts as the card's own screens do (scroll-cue.ts, under
   `name`): while the card is the one being looked at, from the first page's turn, and it rests
   there, each page on its first frame and the card dimmed, while another card plays or this one is
   off screen. The lightbox's copy of the card shares the moment, so it plays the same turn as the card.
   A page waiting for its turn is marked data-turn-waiting, which dims its screen a little
   (live-prototype.tsx) and anything else in its box that reads the mark (recipe-select-demo.tsx's
   labels); it comes back as its turn comes. */

type Cycle = { period: number; offsets: number[] };

export default function PrototypeTurns({ name, children }: { name: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // The page whose turn it is, and whether a change of turn fades: not the first, so a lightbox copy
  // starts out looking the way the card already does.
  const [turn, setTurn] = useState<{ index: number; fade: boolean } | null>(null);
  // The cycle, once every page has told its length, and whether every page is showing (on its first
  // frame, or playing), which is when the card can start it.
  const [cycle, setCycle] = useState<Cycle | null>(null);
  const [ready, setReady] = useState(false);
  const start = useScrollCue(ref, `turns:${name}`, ready);

  useEffect(() => {
    // Indexed in the order the pages take their turns, which is their order here.
    const lengths: number[] = [];
    const shown = new Set<number>();
    const onMessage = (e: MessageEvent) => {
      const type = e.data?.type;
      if (type !== "proto:length" && type !== "proto:ready") return;
      const frames = [...(ref.current?.querySelectorAll("iframe") ?? [])];
      const i = frames.findIndex((f) => f.contentWindow === e.source);
      if (i < 0) return;
      if (type === "proto:ready") {
        shown.add(i);
        if (shown.size === frames.length) setReady(true);
        return;
      }
      lengths[i] = e.data.length;
      if (frames.some((_, j) => lengths[j] === undefined)) return;
      const period = lengths.reduce((sum, length) => sum + length, 0);
      const offsets = lengths.map((_, j) => lengths.slice(0, j).reduce((sum, length) => sum + length, 0));
      setCycle((prev) => (prev?.period === period && prev.offsets.every((o, j) => o === offsets[j]) ? prev : { period, offsets }));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Each page told its turn and the cycle's start, and the turns followed on the same clock, waking
  // at each change of turn; held on the first page's turn until it starts.
  useEffect(() => {
    if (!cycle) return;
    const { period, offsets } = cycle;
    for (const [j, f] of [...(ref.current?.querySelectorAll("iframe") ?? [])].entries()) {
      f.contentWindow?.postMessage({ type: "proto:turn", period, offset: offsets[j], start }, window.location.origin);
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const follow = () => {
      if (start === null) {
        setTurn((prev) => ({ index: 0, fade: prev !== null }));
        return;
      }
      const t = Math.max(0, Date.now() - start) % period;
      let index = 0;
      while (index + 1 < offsets.length && t >= offsets[index + 1]) index++;
      setTurn((prev) => ({ index, fade: prev !== null }));
      timer = setTimeout(follow, (index + 1 < offsets.length ? offsets[index + 1] : period) - t);
    };
    timer = setTimeout(follow, 0);
    return () => clearTimeout(timer);
  }, [cycle, start]);

  return (
    <div ref={ref} className={`relative w-full h-full ${RESTING_CLASS}`} data-resting={ready && start === null ? "" : undefined}>
      {Children.map(children, (child, j) => (
        <div
          className="absolute inset-0 pointer-events-none"
          data-turn-waiting={turn && turn.index !== j ? "" : undefined}
          data-turn-fade={turn?.fade ? "" : undefined}
        >
          {child}
        </div>
      ))}
    </div>
  );
}
