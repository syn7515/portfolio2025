"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import CookScreenDemo from "./cook-screen-demo";
import PrototypeTurns from "./prototype-turns";
import QuickButtonDemo from "./quick-button-demo";
import styles from "./recipe-select-demo.module.css";

/* AlphaGrill's two ways to change recipes on one card: tapping one on the recipe sheet (the cook screen's "tap" scene)
   beside the quick recipe buttons on the cook screen itself, played by turns, the sheet first. Under each screen, what
   it shows and a dot for each tap it takes to change the recipe, two on the sheet and one with a button, each filling
   as the finger lands on it, so the card says what it compares: the page counts its own taps and posts them
   ("proto:taps"); the quick buttons' setup in Settings, done once, isn't counted. The screens and labels are placed by
   recipe-select-demo.module.css. */

const FRAME = {
  top: "var(--screen-top)",
  height: "var(--screen-h)",
  width: "var(--screen-w)",
};

// One screen's label, with its page's taps: the iframe beside it in the turn's box says how many are done.
function Screen({ label, taps, side, children }: { label: string; taps: number; side: "left" | "right"; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState({ done: 0, total: taps });
  // Dots already done when this copy mounted (a lightbox opened mid-take) show done without the pop.
  const [instant, setInstant] = useState(true);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const iframe = ref.current?.querySelector("iframe");
      if (!iframe || e.source !== iframe.contentWindow || e.data?.type !== "proto:taps") return;
      setCount((prev) => (prev.done === e.data.done && prev.total === e.data.total ? prev : { done: e.data.done, total: e.data.total }));
    };
    window.addEventListener("message", onMessage);
    // Messages that land in the first moments are the page catching up, not a finger landing.
    const settle = setTimeout(() => setInstant(false), 600);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(settle);
    };
  }, []);

  return (
    <div ref={ref} className="absolute inset-0">
      {children}
      <div className={`${styles.label} ${styles[side]}`}>
        <span>{label}</span>
        <span className={styles.dots}>
          {Array.from({ length: count.total }, (_, i) => (
            <span
              key={i}
              className={styles.dot}
              data-done={i < count.done ? "" : undefined}
              data-instant={instant ? "" : undefined}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

export default function RecipeSelectDemo() {
  return (
    <div className="relative w-full h-full [container-type:size]">
      <div className={styles.layout}>
        <PrototypeTurns name="recipe-select">
          <Screen label="Recipe sheet" taps={2} side="left">
            <CookScreenDemo
              scene="tap"
              turns
              frame={{ ...FRAME, left: "calc(50% - var(--gap) / 2 - var(--screen-w))" }}
            />
          </Screen>
          <Screen label="Recipe buttons" taps={1} side="right">
            <QuickButtonDemo turns frame={{ ...FRAME, left: "calc(50% + var(--gap) / 2)" }} />
          </Screen>
        </PrototypeTurns>
      </div>
    </div>
  );
}
