/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useNearViewport } from "./carousel/hooks";
import { GRILL_PUSH_FPS, GRILL_PUSH_FRAMES, GRILL_PUSH_QUADS, GRILL_PUSH_VIEW } from "./grill-push-track";
import { alphaVideoUrl, glareShift, playsMotion, screenTransform, videoBlob } from "./grill-render";
import styles from "./grill-push-demo.module.css";

/* AlphaGrill's first GRILL card: the grill itself, waist up and three-quarter on, its display dark. Once the card has
   been scrolled to where it reads, the camera pushes in on the display, which powers on partway and shows the cook
   screen's gauge from the start of its take (the plate heating toward ready), the take then looping as the cook screen's
   own first card did.

   The grill is a render, not the model: its CAD isn't published, so the move was rendered offline from the aniai-home
   3D view (its materials and studio light) to a video with alpha, and to stills for its first and last frames. The
   display is the live cook screen (public/prototypes/alphagrill-cook.html, held on its first frame until cued) carried
   onto the glass frame by frame: the render recorded where the lit area lay in each frame (grill-push-track.ts), and
   each frame the video presents, the screen takes that quad. A faint backlight lifts the picture's blacks off the off
   glass, and a sheen on the cover glass, lit or not, slides across it as the camera comes round.

   The card and its lightbox copy share one move, on the wall clock, as the prototypes share their takes: the copy
   opens on whatever the card shows (and starts the move itself if the card hadn't). The card sets the grill back at
   the start once it has left the screen entirely, so coming back to it plays the move again. With reduced motion (or
   Save-Data) there is no move and no video: the card is at its end, the screen lit, as soon as it's here (before it's in
   view), and stays there. */

const VERSION = "44ebdc25";
const MEDIA = "/media/alphagrill/grill-push";
const PROTOTYPE = "/prototypes/alphagrill-cook.html?embed&scene=gauge&cue";
const LAST = GRILL_PUSH_FRAMES - 1;
// The move's length, and when in it the display powers on: about halfway in, as the push slows, so it lands lit.
const DURATION_MS = (LAST / GRILL_PUSH_FPS) * 1000;
const POWER_ON_MS = 1300;
// Where the card has to be for the move to play: 60% of it on screen above the bottom 35% of the viewport — its middle
// a little below the middle of the screen, where it's being looked at rather than scrolled past. (Or that band nearly
// full of it, for a card taller than 60% fits in.)
const PLAY_BAND = { rootMargin: "0px 0px -35% 0px", threshold: [0, 0.2, 0.4, 0.5, 0.6, 0.7, 0.8, 1] };
const inPlayBand = (e: IntersectionObserverEntry) =>
  e.intersectionRatio >= 0.6 || (!!e.rootBounds && e.intersectionRect.height >= e.rootBounds.height * 0.9);

/* ---------- the move, shared ---------- */

// The card's video keeps the move's time: startedAt is set again from the first frame it presents (a large alpha video
// can take a moment to start), the display powers on when it reaches POWER_ON_MS, and the move is done when it ends.
// The timers only stand in for a video that stalls (or a tab put away), a little after it would have got there.
type Move = { phase: "idle" | "moving" | "done"; startedAt: number | null; on: boolean };
const IDLE: Move = { phase: "idle", startedAt: null, on: false };
const LATE_MS = 250;
let move: Move = IDLE;
const listeners = new Set<() => void>();
let timers: ReturnType<typeof setTimeout>[] = [];
function setMove(next: Move) {
  move = next;
  listeners.forEach((l) => l());
}
function schedule(startedAt: number) {
  timers.forEach(clearTimeout);
  const now = Date.now();
  timers = [
    setTimeout(powerOn, Math.max(0, startedAt + POWER_ON_MS + LATE_MS - now)),
    setTimeout(finishMove, Math.max(0, startedAt + DURATION_MS + LATE_MS - now)),
  ];
}
// skip: straight to the end, lit, with no move (reduced motion, Save-Data).
function startMove(skip: boolean) {
  const now = Date.now();
  if (skip) {
    timers.forEach(clearTimeout);
    timers = [];
    setMove({ phase: "done", startedAt: now - DURATION_MS, on: true });
    return;
  }
  setMove({ phase: "moving", startedAt: now, on: false });
  schedule(now);
}
// The card's video has presented its first frame: the move began then.
function syncMove(startedAt: number) {
  if (move.phase !== "moving" || move.startedAt === null || Math.abs(move.startedAt - startedAt) < 40) return;
  setMove({ ...move, startedAt });
  schedule(startedAt);
}
function powerOn() {
  if (move.phase === "moving" && !move.on) setMove({ ...move, on: true });
}
// To the end: the video has ended (or won't play).
function finishMove() {
  if (move.phase !== "moving") return;
  timers.forEach(clearTimeout);
  timers = [];
  setMove({ ...move, phase: "done", on: true });
}
function resetMove() {
  if (move === IDLE) return;
  timers.forEach(clearTimeout);
  timers = [];
  setMove(IDLE);
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getMove = () => move;
const getServerMove = () => IDLE;

/* ---------- media ---------- */

// The 60% render's width (grill-render.ts alphaVideoUrl: the size goes by the device pixels the stage covers). In the
// move it's never still long enough to tell, and the end still, at full size, takes over.
const SMALL_WIDTH = 1296;

const frameAt = (seconds: number) => Math.min(LAST, Math.max(0, Math.round(seconds * GRILL_PUSH_FPS)));

export default function GrillPushDemo() {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const glareRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  // The frame of the move the display is placed for, and the stage's size it was placed in (kept by a ResizeObserver,
  // so placing a frame reads no layout).
  const frameRef = useRef(0);
  const sizeRef = useRef({ w: 0, h: 0 });
  // Whether this is the lightbox's copy (set as the root mounts, read by effects).
  const inLightboxRef = useRef(false);

  const m = useSyncExternalStore(subscribe, getMove, getServerMove);
  const { phase, startedAt } = m;
  // The move as it stood when this copy mounted: until it changes, the copy shows it without transitions.
  const [mountMove] = useState(getMove);
  const instant = m === mountMove || (mountMove.on && m.on && m.startedAt === mountMove.startedAt);

  const near = useNearViewport(rootRef);
  const [stillsReady, setStillsReady] = useState(false);
  const [screenReady, setScreenReady] = useState(false);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  // The video has put up a frame of this move (so it, not the start still, is what's showing).
  const [videoShowing, setVideoShowing] = useState(false);

  // Places the display (and the glare) for frame i, in the stage's px.
  const place = useCallback((i: number) => {
    frameRef.current = i;
    const stage = stageRef.current, screen = screenRef.current;
    if (!stage || !screen) return;
    if (!sizeRef.current.w) sizeRef.current = { w: stage.clientWidth, h: stage.clientHeight };
    const { w, h } = sizeRef.current;
    const q = GRILL_PUSH_QUADS.slice(i * 8, i * 8 + 8).map((v, k) => v * (k % 2 ? h : w));
    screen.style.transform = screenTransform(q);
    if (glareRef.current) {
      glareRef.current.style.transform = glareShift(GRILL_PUSH_VIEW[i * 2], GRILL_PUSH_VIEW[i * 2 + 1]);
    }
  }, []);

  // Stage size follows the card (and the lightbox's box): keep the display on its frame.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const ro = new ResizeObserver(([e]) => {
      sizeRef.current = { w: e.contentRect.width, h: e.contentRect.height };
      place(frameRef.current);
    });
    ro.observe(stage);
    return () => ro.disconnect();
  }, [place]);

  // The stills, decoded, once the card is near.
  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    const stills = ["start", "end"].map((k) => {
      const img = new Image();
      img.src = `${MEDIA}-${k}.webp?v=${VERSION}`;
      return img.decode();
    });
    Promise.all(stills).then(
      () => { if (!cancelled) setStillsReady(true); },
      () => { if (!cancelled) setStillsReady(true); }
    );
    return () => { cancelled = true; };
  }, [near]);

  // The video, read whole, only where it will play: not with reduced motion or Save-Data, and not for a lightbox copy
  // opened on a move that has already finished (it shows the end still; it reads the video if the move starts over).
  const wantsVideo = near && phase !== "done" && !videoSrc;
  useEffect(() => {
    if (!wantsVideo || !playsMotion()) return;
    let cancelled = false;
    const stagePx = (stageRef.current?.clientWidth ?? 0) * window.devicePixelRatio;
    videoBlob(alphaVideoUrl(MEDIA, VERSION, SMALL_WIDTH, stagePx)).then(
      (src) => { if (!cancelled) setVideoSrc(src); },
      () => {}
    );
    return () => { cancelled = true; };
  }, [wantsVideo]);

  // The cook screen says when it's showing.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const iframe = iframeRef.current;
      if (!iframe || e.source !== iframe.contentWindow || e.data?.type !== "proto:ready") return;
      setScreenReady(true);
    };
    window.addEventListener("message", onMessage);
    // It may have announced itself before this listener existed; one that's showing answers a ping.
    iframeRef.current?.contentWindow?.postMessage("proto:ping", window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, [near]);

  // Its cue: the take starts as the display powers on (on a copy opened later, from that moment, caught up).
  useEffect(() => {
    if (!screenReady) return;
    const start = m.on && m.startedAt !== null ? m.startedAt + POWER_ON_MS : null;
    iframeRef.current?.contentWindow?.postMessage({ type: "proto:cue", start }, window.location.origin);
  }, [screenReady, m.on, m.startedAt]);

  // The video through the move, the display following it frame by frame: each frame it presents
  // (requestVideoFrameCallback), or each animation frame where that's missing.
  useEffect(() => {
    const video = videoRef.current;
    if (phase === "idle") {
      place(0);
      if (video && videoReady) {
        video.pause();
        video.currentTime = 0;
      }
      return;
    }
    if (phase === "done" || !video || !videoReady || startedAt === null) {
      place(LAST);
      video?.pause();
      return;
    }
    let cancelled = false;
    let handle = 0;
    const rvfc = "requestVideoFrameCallback" in video;
    // The card's video keeps the move's time (see syncMove); a lightbox copy's only follows it.
    const keepsTime = !inLightboxRef.current;
    let synced = false, shown = false;
    const follow = (_now: number, meta?: { mediaTime: number }) => {
      if (cancelled) return;
      const t = meta ? meta.mediaTime : video.currentTime;
      place(frameAt(t));
      if (!shown) {
        shown = true;
        setVideoShowing(true);
      }
      if (keepsTime) {
        if (!synced) {
          synced = true;
          syncMove(Date.now() - t * 1000);
        }
        if (t * 1000 >= POWER_ON_MS) powerOn();
      }
      handle = rvfc ? video.requestVideoFrameCallback(follow) : requestAnimationFrame(follow);
    };
    const onEnded = () => { if (keepsTime) finishMove(); };
    video.addEventListener("ended", onEnded);
    // Where the move is now. A video already playing in step with it (the move's start was just set again from it)
    // carries on as it is.
    const at = Math.min(DURATION_MS, Date.now() - startedAt) / 1000;
    if (video.paused || Math.abs(video.currentTime - at) > 0.15) video.currentTime = at;
    video.play().then(
      () => {
        if (cancelled) return;
        handle = rvfc ? video.requestVideoFrameCallback(follow) : requestAnimationFrame(follow);
      },
      () => { if (!cancelled && keepsTime) finishMove(); }
    );
    return () => {
      cancelled = true;
      video.removeEventListener("ended", onEnded);
      if (rvfc) video.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
    };
  }, [phase, startedAt, videoReady, place]);

  // The card plays the move once it's in the band and everything is here, and sets it back once it's off screen.
  // (With no move to play, it goes to the end wherever it is, and it's never set back.)
  const hereButVideo = stillsReady && screenReady;
  useEffect(() => {
    const el = rootRef.current;
    if (!el || inLightboxRef.current || !hereButVideo) return;
    const plays = playsMotion();
    if (plays && !videoReady) return;
    let inBand = false;
    const tryStart = () => {
      if (getMove().phase === "idle" && (inBand || !plays)) startMove(!plays);
    };
    const band = new IntersectionObserver(([e]) => {
      inBand = inPlayBand(e);
      tryStart();
    }, PLAY_BAND);
    const away = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting && plays) resetMove();
    });
    band.observe(el);
    away.observe(el);
    return () => {
      band.disconnect();
      away.disconnect();
    };
  }, [hereButVideo, videoReady]);

  // The lightbox's copy, opened before the card had played: it plays the move itself, once it's here.
  useEffect(() => {
    if (!inLightboxRef.current || !hereButVideo || getMove().phase !== "idle") return;
    const plays = playsMotion();
    if (plays && !videoReady) return;
    const timer = setTimeout(() => {
      if (getMove().phase === "idle") startMove(!plays);
    }, 450);
    return () => clearTimeout(timer);
  }, [hereButVideo, videoReady]);

  // Leaving the page puts the grill back at the start for the next visit.
  useEffect(() => () => {
    if (!inLightboxRef.current) resetMove();
  }, []);

  // A tab put away mid-move comes back to where the move is now (the video doesn't run while it's hidden).
  useEffect(() => {
    const onVisible = () => {
      const v = videoRef.current, mv = getMove();
      if (document.visibilityState !== "visible" || !v || mv.phase !== "moving" || mv.startedAt === null) return;
      v.currentTime = Math.min(DURATION_MS, Date.now() - mv.startedAt) / 1000;
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // Ready once something is on screen: the still, and the cook screen too where the display is lit.
  const pending = !stillsReady || (m.on && !screenReady);
  useEffect(() => {
    if (!pending) rootRef.current?.dispatchEvent(new Event("contentready", { bubbles: true }));
  }, [pending]);

  // Bottom to top: the start still, the video, the end still. The video, once it has shown a frame of this move, stays
  // up under the end still, which fades in over its last frame; the start still stays under anything until then.
  const showVideo = phase !== "idle" && videoShowing;
  const showStart = !showVideo;
  const showEnd = phase === "done" || (phase === "moving" && !videoReady);

  return (
    <div
      ref={(el) => {
        rootRef.current = el;
        // Kept through unmount (the ref is called with null before the effects' cleanup reads it).
        if (el) inLightboxRef.current = !!el.closest("[data-lightbox-live]");
      }}
      className="relative w-full h-full overflow-clip [container-type:size]"
      data-content-pending={pending ? "" : undefined}
      aria-hidden
    >
      <div
        className="media-skeleton inset-0 transition-opacity duration-300 ease-out [[data-lightbox-live]:not([data-lightbox-waiting])_&]:hidden"
        style={{ opacity: stillsReady ? 0 : 1 }}
      />
      <div
        ref={stageRef}
        className={`${styles.stage} transition-opacity duration-300 ease-out [[data-lightbox-live]_&]:transition-none`}
        style={{ opacity: stillsReady ? 1 : 0 }}
      >
        {near && (
          <>
            <img
              src={`${MEDIA}-start.webp?v=${VERSION}`}
              alt=""
              className={styles.media}
              style={{ opacity: showStart ? 1 : 0 }}
              decoding="async"
            />
            {videoSrc && (
              <video
                ref={videoRef}
                src={videoSrc}
                className={styles.media}
                style={{ opacity: showVideo ? 1 : 0 }}
                muted
                playsInline
                preload="auto"
                disablePictureInPicture
                disableRemotePlayback
                onLoadedData={() => setVideoReady(true)}
                onSeeked={() => { if (getMove().phase === "idle") setVideoShowing(false); }}
              />
            )}
            <img
              src={`${MEDIA}-end.webp?v=${VERSION}`}
              alt=""
              className={`${styles.media} ${instant ? "" : styles.end}`}
              style={{ opacity: showEnd ? 1 : 0 }}
              decoding="async"
            />
          </>
        )}
        <div
          ref={screenRef}
          className={styles.screen}
          data-on={m.on && screenReady ? "" : undefined}
          data-instant={instant ? "" : undefined}
        >
          <div className={styles.display}>
            <div className={styles.ui}>
              {near && (
                <iframe
                  ref={iframeRef}
                  src={PROTOTYPE}
                  title="AlphaGrill cook screen prototype"
                  tabIndex={-1}
                  // Inert on the card (a click there opens the lightbox); in the lightbox it takes hover and press,
                  // which the page shows but doesn't act on.
                  className="block w-full h-full border-0 pointer-events-none [[data-lightbox-live]_&]:pointer-events-auto"
                  // See live-prototype.tsx: a dark-mode page would otherwise paint the frame opaque white.
                  style={{ colorScheme: "light" }}
                />
              )}
            </div>
            <div className={styles.backlight} />
          </div>
          <div className={styles.glass}>
            <div ref={glareRef} className={styles.glare} />
          </div>
        </div>
      </div>
    </div>
  );
}
