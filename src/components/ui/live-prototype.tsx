"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { RESTING_CLASS, useScrollCue } from "./scroll-cue";

/* A live HTML prototype (a page under public/prototypes) framed into a carousel card in place of the
   screenshot or recording it replaces. The page is framed rather than ported so the card plays the
   exact prototype the videos were recorded from; it scales its screen to whatever box it gets.
   `frame` places that box where the replaced media was drawn, and `frameClassName` can place it
   instead where the box changes with the viewport, which an inline style can't; `bare` drops the
   outline and shadow for a page whose pieces sit on the card itself.

   `squareFrame` changes the box on the square phone card (label_indicator_carousel.jsx), for a
   frame whose 16:9 and 4:3 placement crops badly carried over to it. Its properties override
   `frame`'s and the rest stand. A container query picks it rather than the viewport, since the
   lightbox's copy of a card is 16:9 whatever the screen. A page can zoom the square card's frame
   out and back in on its own clock by posting "proto:zoom", which moves it to `squareZoomedOutFrame`
   while out (its transform, from a top-left origin) and back to `squareFrame`.

   A fresh iframe paints blank for a few frames before the page loads and catches up with its loop,
   so the frame stays invisible until the page posts "proto:ready" for this scene, with a skeleton
   in its place on the card meanwhile. The root carries
   data-content-pending until then and fires a bubbling "contentready" event, so a container (the
   lightbox) can keep showing what's underneath instead of flashing an empty box.

   A page with lists the reader can scroll (in the lightbox) posts "proto:scroll" with the list's
   name as one moves. The other copies of that page follow it, and a copy that loads later starts
   where each list was left, so the card a lightbox copy closes onto, or opens from, shows the same
   rows.

   The page plays its take while its card is the one being looked at, from the start, and rests on the take's first
   moment, dimmed, while another card plays or this one is off screen (scroll-cue.ts): it's framed with ?cue and told
   the moment the take started ("proto:cue", null while it rests), as soon as it has loaded, so a lightbox copy finds
   its place before it shows. A card that places its own screen (grill-lift-demo.tsx) passes that moment as `start`
   instead, and rests itself. A page taking turns with another (?turns) is started by the pair's card
   (prototype-turns.tsx), not here.

   `loadAhead` holds the page back until the card comes within that margin of the screen (an IntersectionObserver
   rootMargin, "100% 0px" for a screen ahead), for a post whose pages are whole sites: the iframe's own loading="lazy"
   reaches thousands of px ahead, so without it every card's page loads with the post, all at once. Once the reader
   scrolls, the cards still held load one at a time behind those, in the order they come, each once no other is
   loading (its iframe has loaded: what a page waits through after that, before it's ready, is its own timing) and the
   browser is idle, so a card read down to is ready when it's reached instead of showing its skeleton; a reader who
   doesn't scroll loads only the cards in reach. A lightbox copy is on screen from the start and loads at once. */

// Where each page's lists were last scrolled to, by src and then by list name.
const scrollTops = new Map<string, Record<string, number>>();

// loadAhead: the cards still held, in the order they mounted (the post's order), how many held pages are loading, and
// whether the reader has scrolled since the first was held.
const held: { start: () => void }[] = [];
let loadingHeld = 0;
let nextTimer = 0;
let scrolled = false;
function holdUntilScroll() {
  scrolled = false;
  const onScroll = () => {
    scrolled = true;
    loadNextHeld();
  };
  addEventListener("scroll", onScroll, { once: true, passive: true });
}
// Starts the first held card once the reader has scrolled, none is loading and the browser is idle (Safari has no
// requestIdleCallback).
function loadNextHeld() {
  if (!scrolled || loadingHeld || !held.length || nextTimer) return;
  const go = () => {
    nextTimer = 0;
    if (!loadingHeld) held.shift()?.start();
  };
  nextTimer = typeof requestIdleCallback === "function" ? requestIdleCallback(go, { timeout: 2000 }) : window.setTimeout(go, 500);
}

// How the square card's frame zooms between squareFrame and squareZoomedOutFrame.
const ZOOM_TRANSITION = "opacity 300ms ease-out, transform 1000ms cubic-bezier(0.65, 0, 0.35, 1)";

const declarations = (frame: CSSProperties) =>
  Object.entries(frame)
    .map(([property, value]) => `${property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}: ${value} !important;`)
    .join(" ");

// squareFrame (and squareZoomedOutFrame) as stylesheet rules for this copy's boxes, on a card
// squarer than 7:6 (the square one, well clear of 4:3). They have to outrank the inline frame,
// hence !important. A zoom the page passed while catching up lands at once.
function squareFrameRule(id: string, frame: CSSProperties, zoomedOut?: CSSProperties) {
  const box = `[data-frame="${id}"]`;
  const zoom = zoomedOut
    ? `${box} { transform-origin: 0 0 !important; transition: ${ZOOM_TRANSITION} !important; }
       [data-zoomed-out] > ${box} { ${declarations(zoomedOut)} }
       [data-zoom-instant] > ${box} { transition-property: opacity !important; }`
    : "";
  return `@container (aspect-ratio < 7 / 6) { ${box} { ${declarations(frame)} } ${zoom} }`;
}

export type LivePrototypeProps = {
  src: string;
  scene: string;
  title: string;
  frame: CSSProperties;
  frameClassName?: string;
  squareFrame?: CSSProperties;
  squareZoomedOutFrame?: CSSProperties;
  bare?: boolean;
  start?: number | null;
  loadAhead?: string;
};

export default function LivePrototype({ src, scene, title, frame, frameClassName = "", squareFrame, squareZoomedOutFrame, bare = false, start, loadAhead }: LivePrototypeProps) {
  const frameId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  // Keyed to the page: the lightbox reuses this component when stepping between cards, and the
  // iframe navigating to another page is blank again until that one reports ready.
  const [readySrc, setReadySrc] = useState<string | null>(null);
  const ready = readySrc === src;
  // Whether the page has zoomed the square card's frame out, and whether that was a step it passed
  // while catching up (proto:zoom).
  const [zoom, setZoom] = useState({ out: false, instant: true });
  // Whether the page may load yet (loadAhead): the iframe has no src until then.
  const [near, setNear] = useState(loadAhead === undefined);
  const [loaded, setLoaded] = useState(false);
  const heldRef = useRef(false);
  useEffect(() => {
    const root = rootRef.current;
    if (near || !root) return;
    if (root.closest("[data-lightbox-live]")) {
      setNear(true);
      return;
    }
    heldRef.current = true;
    const entry = { start: () => setNear(true) };
    if (!held.length && !loadingHeld) holdUntilScroll();
    held.push(entry);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: loadAhead },
    );
    io.observe(root);
    loadNextHeld();
    return () => {
      io.disconnect();
      const i = held.indexOf(entry);
      if (i >= 0) held.splice(i, 1);
    };
  }, [near, loadAhead]);
  // A held page counts as loading until its iframe has loaded (or 10s, should it never), and the next one waits on it.
  useEffect(() => {
    if (!heldRef.current || !near || loaded || ready) return;
    let counted = true;
    loadingHeld++;
    const release = () => {
      if (!counted) return;
      counted = false;
      loadingHeld--;
      loadNextHeld();
    };
    const timer = window.setTimeout(release, 10000);
    return () => {
      clearTimeout(timer);
      release();
    };
  }, [near, loaded, ready]);
  // The page as framed: waiting for its cue, unless it takes turns.
  const turns = /[?&]turns(&|$)/.test(src);
  const frameSrc = turns ? src : `${src}${src.includes("?") ? "&" : "?"}cue`;
  const ownStart = useScrollCue(rootRef, frameSrc, ready && !turns && start === undefined);
  const cue = start === undefined ? ownStart : start;
  const resting = ready && !turns && start === undefined && cue === null;
  const cueRef = useRef(cue);
  const postCue = () => {
    if (!turns) iframeRef.current?.contentWindow?.postMessage({ type: "proto:cue", start: cueRef.current }, window.location.origin);
  };
  useEffect(() => {
    cueRef.current = cue;
    postCue();
    // postCue only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cue, frameSrc]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const iframe = iframeRef.current;
      if (!iframe || e.source !== iframe.contentWindow || e.data?.scene !== scene) return;
      if (e.data.type === "proto:scroll") {
        const { list, top } = e.data;
        scrollTops.set(src, { ...scrollTops.get(src), [list]: top });
        for (const other of document.querySelectorAll("iframe")) {
          if (other !== iframe && other.getAttribute("src") === frameSrc) {
            other.contentWindow?.postMessage({ type: "proto:scroll", list, top }, window.location.origin);
          }
        }
        return;
      }
      if (e.data.type === "proto:zoom") {
        setZoom({ out: !!e.data.out, instant: !!e.data.instant });
        return;
      }
      if (e.data.type !== "proto:ready") return;
      // Posted ahead of the render that reveals this copy, so they land first.
      postCue();
      for (const [list, top] of Object.entries(scrollTops.get(src) ?? {})) {
        iframe.contentWindow?.postMessage({ type: "proto:scroll", list, top }, window.location.origin);
      }
      setReadySrc(src);
      rootRef.current?.dispatchEvent(new Event("contentready", { bubbles: true }));
    };
    window.addEventListener("message", onMessage);
    // The page may have loaded and announced itself before this listener existed (it starts
    // loading from the server HTML, before hydration), so ask again; one that is showing replies.
    iframeRef.current?.contentWindow?.postMessage("proto:ping", window.location.origin);
    return () => window.removeEventListener("message", onMessage);
    // postCue reads the cue through a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, frameSrc, scene]);

  return (
    // Clipped rather than hidden, so nothing (find in page, scrollIntoView) can scroll a frame that
    // runs past the card's edge back into view.
    <div
      ref={rootRef}
      className={`relative w-full h-full overflow-clip [container-type:size] ${RESTING_CLASS}`}
      data-live-prototype=""
      data-resting={resting ? "" : undefined}
      data-content-pending={ready ? undefined : ""}
      data-zoomed-out={zoom.out ? "" : undefined}
      data-zoom-instant={zoom.instant ? "" : undefined}
      aria-hidden
    >
      {squareFrame && <style>{squareFrameRule(frameId, squareFrame, squareZoomedOutFrame)}</style>}
      {/* The loading skeleton image and video cards show (.media-skeleton in globals.css), in the
          frame's own box; the frame fades in over it once the page is ready. A lightbox copy stays
          wholly transparent until ready and then has to stand in for the card in one frame, so it
          gets neither the skeleton nor the fade — unless the lightbox shows it before it's ready
          (data-lightbox-waiting: a step to a page that's slow to load), when the skeleton shows. */}
      <div
        data-frame={frameId}
        data-shown={ready ? "" : undefined}
        className={`media-skeleton transition-opacity duration-300 ease-[ease-out] [[data-lightbox-live]:not([data-lightbox-waiting])_&]:hidden ${frameClassName}`}
        style={{ ...frame, opacity: ready ? 0 : 1 }}
      />
      <div
        data-frame={frameId}
        className={`absolute transition-opacity duration-300 ease-[ease-out] [[data-lightbox-live]_&]:transition-none ${frameClassName}`}
        style={{ ...frame, opacity: ready ? 1 : 0 }}
      >
        {/* The screen itself, inside the box the frame places. While another page on its card has
            the turn (prototype-turns.tsx) it dims a little, screen, outline and shadow together, in
            its own colours and at its own size, so it doesn't read as an older or disabled screen
            (the card's labels say which is playing); it eases back once the card has settled which
            page that is. */}
        <div
          className={`absolute inset-0 overflow-hidden [[data-turn-waiting]_&]:opacity-60 [[data-turn-fade]_&]:transition-opacity [[data-turn-fade]_&]:duration-500 [[data-turn-fade]_&]:ease-out ${bare ? "" : "shadow-[0px_1px_1px_-0.5px_rgba(0,0,0,0.10),0px_3px_3px_-1.5px_rgba(0,0,0,0.10)] dark:shadow-[0px_2px_4px_rgba(0,0,0,0.25)]"}`}
        >
          <iframe
            ref={iframeRef}
            src={near ? frameSrc : undefined}
            onLoad={() => {
              postCue();
              if (iframeRef.current?.getAttribute("src")) setLoaded(true);
            }}
            title={title}
            // With loadAhead this copy has settled when to load, so the browser's own lazy loading would only hold a
            // card queued from further down back until it's near, and the queue with it.
            loading={loadAhead === undefined ? "lazy" : "eager"}
            tabIndex={-1}
            // Inert on the carousel card (a click there opens the lightbox); in the lightbox it takes
            // real hover and press, which the page shows but doesn't act on.
            className="block w-full h-full border-0 pointer-events-none [[data-lightbox-live]_&]:pointer-events-auto"
            // The site's <meta name="color-scheme" content="light dark"> makes a "normal" iframe count
            // as dark in dark mode, while the page inside declares nothing and counts as light. When
            // the two differ the browser paints the iframe opaque white, so pin it to light to match.
            style={{ colorScheme: "light" }}
          />
          {/* A cover over the card's frame, for a finger: Safari on a phone scrolls a page in a frame
              under a swipe even when the frame takes no pointer, so a thumb moving down the post across
              a card scrolled the page inside it (the HOME card ended on its footer) rather than the post
              (2026-12-19 "스와이프 문제도 고쳐줘"). A tap on it still reaches the card and opens the
              lightbox, where the frame takes the pointer and the cover is gone. */}
          <div className="absolute inset-0 [[data-lightbox-live]_&]:hidden" />
          {/* Outline drawn above the iframe: an inset shadow on the wrapper would sit under it. */}
          {!bare && (
            <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_0_1px_rgba(0,0,0,0.10)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)]" />
          )}
        </div>
      </div>
    </div>
  );
}
