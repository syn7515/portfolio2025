/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useNearViewport } from "./carousel/hooks";
import { RESTING_CLASS, useScrollCue } from "./scroll-cue";
import CookScreenDemo from "./cook-screen-demo";
import { GRILL_LIFT } from "./grill-lift-track";
import { alphaVideoUrl, glareShift, playsMotion, screenTransform, videoBlob } from "./grill-render";
import styles from "./grill-lift-demo.module.css";

/* AlphaGrill's second CLEAN card: the cleaning positions. The cook screen's area take plays beside the grill itself:
   staff pick Bottom on the position picker and confirm, and the grill's lower griddle rises out of the way so the
   cavity under it can be cleaned; then back to Grills, and it comes back down.

   The grill is a render, not the model: its CAD isn't published, so the take was rendered offline from the aniai-home 3D
   view, one still camera, to an alpha video the length of the take (grill-lift-track.ts), and to stills of the griddle
   down and up. The take plays as the other cards' screens do (scroll-cue.ts): while the card is the one being looked
   at, from the start, resting there, dimmed, while another card plays or this one is off screen. The card keeps that
   moment and hands it to the screen beside the grill and the faint one on its glass (each a cook screen waiting for its
   cue, alphagrill-cook.html), and the video loops on it too, so all three, and the lightbox's copy, show the same moment.
   The video plays while the card is on screen, held to the take by running a little fast or slow, or by a jump when
   it's far off (a tab that slept). Until it's playing in step, the stills show the griddle where the take has it; with
   reduced motion or Save-Data there's no video, and the raised still fades in and out over each move instead. */

const VERSION = "ee76c4e0";
const MEDIA = "/media/alphagrill/grill-lift";
const PROTOTYPE = "/prototypes/alphagrill-cook.html?embed&scene=area&cue";
// The 60% render's width (grill-render.ts alphaVideoUrl).
const SMALL_WIDTH = 768;
const { fps: FPS, takeMs: TAKE_MS, rise: RISE, fall: FALL, quad: QUAD, view: VIEW } = GRILL_LIFT;
const LENGTH = TAKE_MS / 1000;
// Where the take is now, in seconds, for the moment it started (at its start while it's held, start null).
const takeTime = (start: number | null) => (start === null ? 0 : (Math.max(0, Date.now() - start) % TAKE_MS) / 1000);
// Where the stills have the griddle up: from the rise's start to the fall's start (with reduced motion, the fades over
// each move start there too).
const UP_FROM = RISE[0] / FPS;
const UP_TO = FALL[0] / FPS;
const MOVE_S = (RISE[1] - RISE[0]) / FPS;
// How far behind the take (seconds; ahead, negative) the video is at media time t, across the loop's seam.
function lag(t: number, start: number | null) {
  const d = (((takeTime(start) - t) % LENGTH) + LENGTH) % LENGTH;
  return d > LENGTH / 2 ? d - LENGTH : d;
}

// The cook screen beside the grill: the layout's box for it (grill-lift-demo.module.css).
const SCREEN_FRAME = {
  height: "var(--screen-h)",
  width: "var(--screen-w)",
  top: "calc(50% - var(--screen-h) / 2)",
  left: "var(--screen-x)",
};

export default function GrillLiftDemo() {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const near = useNearViewport(rootRef);
  // Whether the grill moves (reduced motion, Save-Data), known once mounted.
  const [motion, setMotion] = useState<boolean | null>(null);
  const [up, setUp] = useState(false);
  const [stillsReady, setStillsReady] = useState(false);
  const [screenReady, setScreenReady] = useState(false);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  // When the take started, once the card was scrolled to it (null while it's held at its start).
  const start = useScrollCue(rootRef, PROTOTYPE, stillsReady && screenReady);

  // The display onto the glass, for the stage's size.
  const place = useCallback((w: number, h: number) => {
    const screen = screenRef.current;
    if (screen) screen.style.transform = screenTransform(QUAD.map((v, k) => v * (k % 2 ? h : w)));
  }, []);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const ro = new ResizeObserver(([e]) => place(e.contentRect.width, e.contentRect.height));
    ro.observe(stage);
    return () => ro.disconnect();
  }, [place]);

  useEffect(() => {
    const timer = setTimeout(() => setMotion(playsMotion()), 0);
    return () => clearTimeout(timer);
  }, []);

  // Where the stills have the griddle, kept with the take: set at each of its two changes.
  useEffect(() => {
    if (!near) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = takeTime(start);
      setUp(t >= UP_FROM && t < UP_TO);
      if (start === null) return;
      const next = [UP_FROM, UP_TO, LENGTH].find((b) => b > t + 0.001) ?? LENGTH;
      timer = setTimeout(tick, (next - t) * 1000 + 20);
    };
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [near, start]);

  // The stills, decoded, once the card is near.
  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    const stills = ["down", "up"].map((k) => {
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

  // The video, read whole, where the grill moves.
  useEffect(() => {
    if (!near || !motion || videoSrc) return;
    let cancelled = false;
    const stagePx = (stageRef.current?.clientWidth ?? 0) * window.devicePixelRatio;
    videoBlob(alphaVideoUrl(MEDIA, VERSION, SMALL_WIDTH, stagePx)).then(
      (src) => { if (!cancelled) setVideoSrc(src); },
      () => {}
    );
    return () => { cancelled = true; };
  }, [near, motion, videoSrc]);

  // Its frames read in as soon as it has a source: iOS Safari stops a video that's only been given one at its metadata
  // (no loadeddata, so it would never be ready) until it's asked to load or play.
  useEffect(() => {
    if (videoSrc) videoRef.current?.load();
  }, [videoSrc]);

  // On screen, and the page in front: the video plays only then.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting));
    io.observe(el);
    const onVisibility = () => setPageVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // The video on the take's clock: started where the take is, then each frame it presents (requestVideoFrameCallback,
  // or each animation frame where that's missing) nudged toward it, a quarter faster or slower at most, or put back
  // when it's a second or more off. It's shown over the stills once it's within a quarter second.
  useEffect(() => {
    const video = videoRef.current, stage = stageRef.current;
    if (!video || !stage || !videoReady) return;
    if (!onScreen || !pageVisible || start === null) {
      video.pause();
      if (start === null) video.currentTime = 0;
      stage.removeAttribute("data-video");
      return;
    }
    let cancelled = false;
    let handle = 0;
    const rvfc = "requestVideoFrameCallback" in video;
    const next = () => { handle = rvfc ? video.requestVideoFrameCallback(follow) : requestAnimationFrame(follow); };
    function follow(_now: number, meta?: { mediaTime: number }) {
      if (cancelled) return;
      const d = lag(meta ? meta.mediaTime : video!.currentTime, start);
      if (Math.abs(d) >= 1) {
        video!.currentTime = takeTime(start) + 0.15;
      } else {
        const rate = Math.abs(d) < 0.03 ? 1 : 1 + Math.max(-0.25, Math.min(0.25, d));
        if (Math.abs(video!.playbackRate - rate) > 0.01) video!.playbackRate = rate;
      }
      stage!.toggleAttribute("data-video", Math.abs(d) < 0.25);
      next();
    }
    video.currentTime = takeTime(start) + 0.15;
    video.play().then(
      () => { if (!cancelled) next(); },
      () => {}
    );
    return () => {
      cancelled = true;
      if (rvfc) video.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
      video.pause();
      stage.removeAttribute("data-video");
    };
  }, [videoReady, onScreen, pageVisible, start]);

  // The display on the glass says when it's showing.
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

  // The faint display's cue: the take's start (the screen beside the grill is handed it as a prop).
  const postCue = useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage({ type: "proto:cue", start }, window.location.origin);
  }, [start]);
  useEffect(postCue, [postCue]);

  // Ready once the grill is on screen (the cook screen beside it says so for itself).
  const pending = !stillsReady;
  useEffect(() => {
    if (!pending) rootRef.current?.dispatchEvent(new Event("contentready", { bubbles: true }));
  }, [pending]);

  const fade = motion === false;

  return (
    <div
      ref={rootRef}
      className={`relative w-full h-full overflow-clip [container-type:size] ${RESTING_CLASS}`}
      data-content-pending={pending ? "" : undefined}
      data-resting={!pending && start === null ? "" : undefined}
      aria-hidden
    >
      <div className={styles.layout}>
        <div
          ref={stageRef}
          className={`${styles.stage} transition-opacity duration-300 ease-out [[data-lightbox-live]_&]:transition-none`}
          style={{ opacity: stillsReady ? 1 : 0 }}
        >
          {near && (
            <>
              <img src={`${MEDIA}-down.webp?v=${VERSION}`} alt="" className={`${styles.media} ${styles.still}`} decoding="async" />
              <img
                src={`${MEDIA}-up.webp?v=${VERSION}`}
                alt=""
                className={`${styles.media} ${styles.still} ${fade ? styles.fade : ""}`}
                style={{ opacity: up ? 1 : 0, transitionDuration: fade ? `${MOVE_S}s` : undefined }}
                decoding="async"
              />
              {videoSrc && (
                <video
                  ref={videoRef}
                  src={videoSrc}
                  className={`${styles.media} ${styles.video}`}
                  muted
                  loop
                  playsInline
                  preload="auto"
                  disablePictureInPicture
                  disableRemotePlayback
                  onLoadedData={() => setVideoReady(true)}
                />
              )}
            </>
          )}
          <div ref={screenRef} className={styles.screen} data-on={screenReady ? "" : undefined}>
            <div className={styles.display}>
              {near && (
                <iframe
                  ref={iframeRef}
                  src={PROTOTYPE}
                  onLoad={postCue}
                  title="AlphaGrill cook screen prototype, on the grill"
                  tabIndex={-1}
                  className="absolute inset-0 block w-full h-full border-0 pointer-events-none"
                  // See live-prototype.tsx: a dark-mode page would otherwise paint the frame opaque white.
                  style={{ colorScheme: "light" }}
                />
              )}
              <div className={styles.backlight} />
            </div>
            <div className={styles.glass}>
              <div className={styles.glare} style={{ transform: glareShift(VIEW[0], VIEW[1]) }} />
            </div>
          </div>
        </div>
        <CookScreenDemo scene="area" frame={SCREEN_FRAME} start={start} />
      </div>
    </div>
  );
}
