/* eslint-disable @next/next/no-img-element */
"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import {
  useLightboxDimensions,
  calculateImagePosition,
  LIGHTBOX_CAPTION_GAP,
  LIGHTBOX_MEDIA_LIFT,
  LIGHTBOX_NAV_GAP,
  type CarouselItem,
} from "./hooks";
import { GrillLines } from "./grill-lines";
import { renderCaptionWithBadges } from "@/components/ui/sup-caption-badge";
import { DescriptionBackdrop } from "@/components/ui/description-backdrop";
import { keepOnMainThread } from "@/lib/motion";

/* Prev and next are one pill split down the middle by a hairline. It floats over the backdrop, so
   its edge comes from the shadow's own hairline ring (smooth-shadow-ring) rather than a border or a
   blurred 1px layer standing in for one — a separate edge reads as a second, greyer line just
   outside the first. The light ring is tinted up from the plugin's 5% default: the pill sits on a
   light stone backdrop (LIGHT_SCRIM_TONE), where 5% black leaves it barely detached from it. Dark mode
   keeps the plugin's white hairline. The divider takes the ring's tones, so it reads as the same
   line carried across the middle. */
const NAV_PILL_CLASS =
  "flex rounded-full pointer-events-auto cursor-default smooth-shadow-ring-sm smooth-ring-black/10 dark:smooth-ring-white/18";
const NAV_DIVIDER_CLASS = "w-px self-stretch bg-black/10 dark:bg-white/18";
/* Each half rounds its own outer end, so a disabled half's fill keeps to the pill's shape, and sits
   its arrow nearer the divider than the end (the padding on each half is set where it's used).
   Each half also carries a hairline ring of its own, transparent until it's hovered (navButtonColors):
   it lies over the pill's ring along that half's edge and over the divider beside it, so hover tints
   just the edge around the half. Positioned, so the divider doesn't paint over it. The rounding
   would also cut the half's corners out of what a click can hit, and a press there fell through to
   the backdrop and closed the lightbox, so a bare ::before fills out the half's whole rectangle as
   its target, and reaches past the pill besides: 8px above and below and 12px off its outer end
   (set where each half is used), taking the 44x42 half to a ~56x58 target with nothing drawn any
   bigger. A press scales the arrow rather than the half: the half would only shrink into a fill
   of its own colour. */
const NAV_BUTTON_CLASS =
  "group relative py-[14px] before:absolute before:-inset-y-2 transition-[background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]";
const NAV_ICON_CLASS =
  "w-[18px] h-[18px] transition-[scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-safe:group-enabled:group-active:scale-90 group-enabled:group-active:!text-rose-800 dark:group-enabled:group-active:!text-rose-500";

const navFill = (isDarkMode: boolean) => (isDarkMode ? '#18181b' : '#ffffff');

/* The scrims' tones (the bg-stone-300/90 and dark:bg-zinc-950/90 on the backdrop below must match
   them). The caption's wash is a wash of the scrim, so the two read as one. */
const LIGHT_SCRIM_TONE = 'var(--color-stone-300)';
const DARK_SCRIM_TONE = 'var(--color-zinc-950)';
const navRing = (color: string) => `0 0 0 var(--smooth-ring-width, 1px) ${color}`;

/* Disabled is a solid fill and icon colour rather than a fade: a faded half let the page behind
   the backdrop show through it. The solids are the tones that 40% fade landed on over each
   backdrop, so the disabled half reads the same, just opaque. The light pair is the one worked out
   over the old stone-100 scrim, kept as it is rather than following the scrim as it darkened.
   Hover leaves the fill alone and takes the site's rose accent — rose-700 in light, rose-400 in
   dark, as on the project rows and links — on the icon, tinting the half's ring with it. A press
   takes the icon a step deeper, to rose-800 / rose-500 (NAV_ICON_CLASS), as every rose hover does. */
function navButtonColors(isDarkMode: boolean, isDisabled: boolean, isHovered: boolean): CSSProperties {
  if (isDisabled) {
    return isDarkMode
      ? { backgroundColor: '#101013', color: '#717172', boxShadow: navRing('transparent') }
      : { backgroundColor: '#fafaf9', color: '#b1b0ad', boxShadow: navRing('transparent') };
  }
  const backgroundColor = navFill(isDarkMode);
  if (isHovered) {
    const rose = isDarkMode ? 'var(--color-rose-400)' : 'var(--color-rose-700)';
    return {
      backgroundColor,
      color: rose,
      boxShadow: navRing(`color-mix(in srgb, ${rose} ${isDarkMode ? 40 : 30}%, transparent)`),
    };
  }
  return { backgroundColor, color: isDarkMode ? '#ffffff' : '#44403c', boxShadow: navRing('transparent') };
}

export type TransformSnapshot = {
  x: number;
  y: number;
  width: number;
  height: number;
  finalWidth: number;
  finalHeight: number;
};

interface LightboxProps {
  presenceKey: number;
  isOpen: boolean;
  closeLightbox: () => void;
  prevLightbox: () => void;
  nextLightbox: () => void;
  lightboxIndex: number;
  normalizedItems: CarouselItem[];
  initialTransform: TransformSnapshot | null;
  exitTransform: TransformSnapshot | null;
  exitDuration: number;
  isDarkMode: boolean;
  onExitComplete?: () => void;
  onContentReady?: () => void;
}

/** The item the box has on show, and whether it's ready or standing in as its loading skeleton. */
type ShownLayer = { index: number; ready: boolean };

interface LightboxContentProps {
  items: CarouselItem[];
  index: number;
  shown: ShownLayer | null;
  onShow: (index: number, ready: boolean) => void;
  initialTransform: TransformSnapshot | null;
  exitTransform: TransformSnapshot | null;
  exitDuration: number;
  isDarkMode: boolean;
  dimensions: { width: number; height: number };
  onContentReady?: () => void;
}

interface LightboxVideoProps {
  src: string;
  poster?: string | null;
  className: string;
  style: CSSProperties;
  autoPlay: boolean;
  loop: boolean;
  muted: boolean;
  controls: boolean;
  ariaLabel: string;
  /** False while the open animation runs: the video stays unloaded (poster only) until it settles. */
  load: boolean;
}

function LightboxVideo({
  src,
  poster,
  className,
  style,
  autoPlay,
  loop,
  muted,
  controls,
  ariaLabel,
  load,
}: LightboxVideoProps) {
  const [isReady, setIsReady] = useState(false);

  return (
    <>
      {poster && (
        <img
          src={poster}
          alt=""
          aria-hidden
          className={className}
          fetchPriority="high"
          style={{
            ...style,
            opacity: isReady ? 0 : 1,
            pointerEvents: 'none',
          }}
        />
      )}
      <video
        src={load ? src : undefined}
        poster={poster ?? undefined}
        className={className}
        autoPlay={autoPlay}
        loop={loop}
        muted={muted}
        controls={controls}
        playsInline
        preload="auto"
        aria-label={ariaLabel}
        onLoadedData={() => setIsReady(true)}
        onCanPlay={() => setIsReady(true)}
        style={{
          ...style,
          opacity: isReady ? 1 : 0,
          pointerEvents: isReady ? 'auto' : 'none',
        }}
      />
    </>
  );
}

// A live page counts as one when it's markup rather than an image or a video.
const isLiveContent = (item: CarouselItem) => !!item.content && !item.imageUrl && !item.videoUrl;

// How long a step holds the item before while a live page loads, before showing its skeleton.
const SKELETON_AFTER_MS = 150;

// How long the box rests with nothing loading before it loads a neighbouring item, unseen.
const PRELOAD_AFTER_MS = 250;

interface MediaLayerProps {
  index: number;
  item: CarouselItem;
  isDarkMode: boolean;
  /** On show before it's ready: a live page shows its loading skeleton (LivePrototype). */
  waiting: boolean;
  /** False while the open animation runs: a video stays unloaded (poster only) until it settles. */
  load: boolean;
  onReady: (index: number) => void;
}

/* One item's media inside the lightbox box: a live page, a positioned image or video over its card
   background, or a full-cover one. It reports ready once it has something to show — a live page
   when it fires "contentready", an image or a video's poster once it has loaded (or failed) — so
   the box can keep the item before it on show until then. */
function MediaLayer({ index, item, isDarkMode, waiting, load, onReady }: MediaLayerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isContentItem = isLiveContent(item);
  const hasPositionedImage = item.imageSizePercent != null && item.imageUrl;
  const hasPositionedVideo = item.imageSizePercent != null && item.videoUrl;
  const hasPositionedMedia = hasPositionedImage || hasPositionedVideo;
  const hasVideo = !!item.videoUrl;
  const withBackgroundLines = item.cardVariant === "with-background-lines";

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ready = () => onReady(index);
    if (isContentItem) {
      // Live markup that loads asynchronously (an iframe) marks itself data-content-pending until
      // it fires "contentready". A card with more than one such page is ready with the last of them.
      const pending = new Set(el.querySelectorAll("[data-content-pending]"));
      if (!pending.size) {
        ready();
        return;
      }
      const onContentReady = (e: Event) => {
        pending.delete(e.target as Element);
        for (const p of pending) if (!p.isConnected || !p.hasAttribute("data-content-pending")) pending.delete(p);
        if (!pending.size) ready();
      };
      el.addEventListener("contentready", onContentReady);
      return () => el.removeEventListener("contentready", onContentReady);
    }
    const img = el.querySelector("img");
    if (!img || img.complete) {
      ready();
      return;
    }
    img.addEventListener("load", ready);
    img.addEventListener("error", ready);
    return () => {
      img.removeEventListener("load", ready);
      img.removeEventListener("error", ready);
    };
  }, [index, isContentItem, onReady]);

  if (isContentItem) {
    // Live markup: laid out at the final 16:9 size like everything else, so its cqw/em sizing
    // resolves once against the lightbox box and the FLIP scale carries it to and from the card.
    return (
      <div
        ref={ref}
        data-lightbox-live=""
        data-lightbox-waiting={waiting ? "" : undefined}
        className="absolute inset-0 overflow-hidden rounded-[4px]"
        style={{ backgroundColor: isDarkMode ? '#232326' : '#fafafa' }}
      >
        {item.content}
      </div>
    );
  }

  if (hasPositionedMedia) {
    // Positioned image or video mode with background layers
    return (
      <div ref={ref} className="absolute inset-0 overflow-hidden rounded-[4px]">
        {withBackgroundLines ? (
          <>
            <div className="absolute inset-0 bg-stone-100 dark:bg-zinc-800" aria-hidden />
            {item.backgroundLines === "grill" && (
              <div className="absolute inset-0 pointer-events-none z-0 text-stone-300 dark:text-zinc-700" aria-hidden>
                <GrillLines className="w-full h-full" />
              </div>
            )}
            {hasPositionedVideo && (
              <LightboxVideo
                src={item.videoUrl!}
                poster={item.imageUrl}
                className="absolute object-contain z-[1]"
                autoPlay={item.videoAutoplay ?? true}
                loop={item.videoLoop ?? true}
                muted={item.videoMuted ?? true}
                controls={item.videoControls ?? false}
                ariaLabel={item.alt || item.label || "Lightbox video"}
                load={load}
                style={{
                  display: 'block',
                  transformOrigin: 'center center',
                  height: `${item.imageSizePercent}%`,
                  width: 'auto',
                  ...calculateImagePosition(item.imagePosition)
                }}
              />
            )}
          </>
        ) : (
          <>
            <div
              className="absolute inset-0"
              style={{ backgroundColor: isDarkMode ? '#232326' : '#fafafa' }}
            />
            {hasPositionedVideo ? (
              <LightboxVideo
                src={item.videoUrl!}
                poster={item.imageUrl}
                className="absolute object-contain"
                autoPlay={item.videoAutoplay ?? true}
                loop={item.videoLoop ?? true}
                muted={item.videoMuted ?? true}
                controls={item.videoControls ?? false}
                ariaLabel={item.alt || item.label || "Lightbox video"}
                load={load}
                style={{
                  display: 'block',
                  transformOrigin: 'center center',
                  height: `${item.imageSizePercent}%`,
                  width: 'auto',
                  ...calculateImagePosition(item.imagePosition),
                  ...(item.withInsetShadow ? {
                    boxShadow: isDarkMode
                      ? 'inset 0 1px 0 0 rgba(255,255,255,0.12), inset 0 0 0 1px rgba(255,255,255,0.10), 0px 0px 0px 1px rgba(0,0,0,0.22), 0px 4px 8px rgba(0,0,0,0.30)'
                      : '0px 0px 0px 1px rgba(0,0,0,0.12), 0px 2px 3px -0.5px rgba(0,0,0,0.12), 0px 6px 6px -2px rgba(0,0,0,0.10)'
                  } : {})
                }}
              />
            ) : (
              <img
                src={item.imageUrl ?? "/placeholder.svg"}
                alt={item.alt || item.label || "Lightbox image"}
                className="absolute object-contain"
                style={{
                  opacity: 1,
                  display: 'block',
                  transformOrigin: 'center center',
                  height: `${item.imageSizePercent}%`,
                  width: 'auto',
                  ...calculateImagePosition(item.imagePosition),
                  ...(item.withInsetShadow ? {
                    boxShadow: isDarkMode
                      ? 'inset 0 1px 0 0 rgba(255,255,255,0.12), inset 0 0 0 1px rgba(255,255,255,0.10), 0px 0px 0px 1px rgba(0,0,0,0.22), 0px 4px 8px rgba(0,0,0,0.30)'
                      : '0px 0px 0px 1px rgba(0,0,0,0.12), 0px 2px 3px -0.5px rgba(0,0,0,0.12), 0px 6px 6px -2px rgba(0,0,0,0.10)'
                  } : {})
                }}
              />
            )}
          </>
        )}
      </div>
    );
  }

  // Full-cover image or video mode
  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden rounded-[4px]">
      {hasVideo ? (
        <LightboxVideo
          src={item.videoUrl!}
          poster={item.imageUrl}
          className="absolute inset-0 object-contain w-full h-full"
          autoPlay={item.videoAutoplay ?? true}
          loop={item.videoLoop ?? true}
          muted={item.videoMuted ?? true}
          controls={item.videoControls ?? false}
          ariaLabel={item.alt || item.label || "Lightbox video"}
          load={load}
          style={{ display: 'block', transformOrigin: 'center center' }}
        />
      ) : (
        <img
          src={item.imageUrl ?? "/placeholder.svg"}
          alt={item.alt || item.label || "Lightbox image"}
          className="object-contain w-full h-full"
          style={{ opacity: 1, display: 'block', transformOrigin: 'center center' }}
        />
      )}
    </div>
  );
}

function LightboxContent({
  items,
  index,
  shown,
  onShow,
  initialTransform,
  exitTransform,
  exitDuration,
  isDarkMode,
  dimensions,
  onContentReady,
}: LightboxContentProps) {
  // FLIP: the box is laid out once at its final size and only x/y/scale animate, so the open/close
  // runs on the compositor instead of re-laying-out, re-clipping and re-painting the media and its
  // shadows every frame the way a width/height tween does.
  // The box is always the 16:9 lightbox frame, so the size it opens to is the size it stays at —
  // no second resize once the entrance finishes.
  const baseWidth = dimensions.width;
  const baseHeight = dimensions.height;
  // Fetching and decoding a video competes with the open animation, so it waits for it to settle.
  const [isSettled, setIsSettled] = useState(!initialTransform);
  const toScale = (t: TransformSnapshot) => ({
    x: t.x,
    y: t.y,
    scaleX: t.width / baseWidth,
    scaleY: t.height / baseHeight,
  });
  // The box stays put while the lightbox steps between items; only what's in it changes. The item
  // on show (`shown`, kept by Lightbox so the caption follows it) stays until the next one has
  // something to show, and only then gives way, so a step never leaves the box empty or replays the
  // entrance. A live page that takes longer than SKELETON_AFTER_MS takes over sooner, as its loading
  // skeleton, rather than holding the item before for long. Until the first item is ready the box
  // isn't shown at all: it holds on its card, which keeps showing underneath (a live copy can take a
  // few frames to load), and the card only hides (onContentReady) once the box can stand in.
  const shownIndex = shown?.index ?? null;
  const hasEntered = shown !== null;
  const readyIndex = shown?.ready ? shown.index : null;
  useEffect(() => {
    if (readyIndex !== null) onContentReady?.();
  }, [readyIndex, onContentReady]);

  // Every item the box has loaded this opening stays loaded (a carousel holds a handful), so a step
  // back is as quick as a step on. Once the entrance has settled and nothing is loading, the box
  // loads the next item along, unseen, then the one before: a step to it then swaps at once, with
  // no load competing with it. The item stepped to always loads, preloaded or not.
  const [loaded, setLoaded] = useState<number[]>([index]);
  const [readyLayers, setReadyLayers] = useState<number[]>([]);
  const markReady = useCallback((i: number) => setReadyLayers((r) => (r.includes(i) ? r : [...r, i])), []);
  // Recorded as the render that steps to it runs (React's way for state that follows a prop), so the
  // item's layer is in the same render.
  if (!loaded.includes(index)) setLoaded([...loaded, index]);
  const layers = loaded;
  const isLoading = layers.some((i) => !readyLayers.includes(i));
  useEffect(() => {
    if (!isSettled || isLoading) return;
    const neighbour = [index + 1, index - 1].find((i) => i >= 0 && i < items.length && !loaded.includes(i));
    if (neighbour === undefined) return;
    const timer = window.setTimeout(
      () => setLoaded((l) => (l.includes(neighbour) ? l : [...l, neighbour])),
      PRELOAD_AFTER_MS
    );
    return () => window.clearTimeout(timer);
  }, [isSettled, isLoading, index, items.length, loaded]);

  // The item stepped to goes on show as soon as it's ready — in the same frame, if it was preloaded
  // — and the caption with it (a layout effect, so both land before the frame paints).
  const currentReady = readyLayers.includes(index);
  const isShowingCurrent = shownIndex === index && !!shown?.ready;
  useLayoutEffect(() => {
    if (currentReady && !isShowingCurrent) onShow(index, true);
  }, [currentReady, isShowingCurrent, index, onShow]);
  const steppingToLive = shownIndex !== null && shownIndex !== index && !currentReady && isLiveContent(items[index]);
  useEffect(() => {
    if (!steppingToLive) return;
    const timer = window.setTimeout(() => onShow(index, false), SKELETON_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [steppingToLive, index, onShow]);

  // A live page keeps redrawing (its loop plays on) while the box shrinks back onto its card, and
  // every redraw re-rasters the scaled frame mid-close. The copy is on its way out, so it's asked to
  // hold still ("proto:pause"); a page that doesn't listen carries on as before.
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!exitTransform) return;
    boxRef.current?.querySelectorAll("iframe").forEach((frame) => {
      frame.contentWindow?.postMessage("proto:pause", window.location.origin);
    });
  }, [exitTransform]);

  return (
    <motion.div
      ref={boxRef}
      className="relative pointer-events-auto rounded-[4px]"
      initial={initialTransform ? toScale(initialTransform) : false}
      animate={!hasEntered && initialTransform ? toScale(initialTransform) : { x: 0, y: 0, scaleX: 1, scaleY: 1 }}
      exit={exitTransform ? toScale(exitTransform) : {}}
      transition={{
        duration: exitTransform ? exitDuration : 0.4,
        ease: [0.77, 0, 0.175, 1] as const,
      }}
      onAnimationComplete={() => setIsSettled(true)}
      style={{
        width: baseWidth,
        height: baseHeight,
        transformOrigin: 'center center',
        willChange: 'transform',
        aspectRatio: '16/9',
        boxSizing: 'border-box',
      }}
    >
      {/* Only the item on show is seen; the one stepped to sits over it until it's ready, and
          preloaded ones wait under both. */}
      {layers.map((i) => (
        <div
          key={i}
          className="absolute inset-0"
          style={{
            opacity: i === shownIndex ? 1 : 0,
            zIndex: i === index ? 1 : 0,
            pointerEvents: i === shownIndex ? undefined : 'none',
          }}
          aria-hidden={i === shownIndex ? undefined : true}
        >
          <MediaLayer
            index={i}
            item={items[i]}
            isDarkMode={isDarkMode}
            waiting={i === shownIndex && !shown?.ready}
            load={isSettled}
            onReady={markReady}
          />
        </div>
      ))}
      {/* Border overlay above the media, so its shadow is not clipped */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: hasEntered ? 1 : 0,
          boxShadow: isDarkMode
            ? 'inset 0 1px 0 0 rgba(255,255,255,0.03), inset 0 0 0 1px rgba(255,255,255,0.03), 0px 4px 12px rgba(0,0,0,0.4)'
            : '0px 0px 1px 0px rgba(0,0,0,0.4), 0px 4px 8px 0px rgba(0,0,0,0.08)',
          boxSizing: 'border-box',
          borderRadius: '4px',
          zIndex: 10,
        }}
      />
    </motion.div>
  );
}

export function Lightbox({
  presenceKey,
  isOpen,
  closeLightbox,
  prevLightbox,
  nextLightbox,
  lightboxIndex,
  normalizedItems,
  initialTransform,
  exitTransform,
  exitDuration,
  isDarkMode,
  onExitComplete,
  onContentReady,
}: LightboxProps) {
  const dimensions = useLightboxDimensions();
  const isPrevDisabled = lightboxIndex === 0;
  const isNextDisabled = lightboxIndex >= normalizedItems.length - 1;
  // Written straight to the DOM: the cursor changes on mousemove, which shouldn't re-render the lightbox
  const hitAreaRef = useRef<HTMLDivElement>(null);
  const setCursorStyle = (cursor: string) => {
    if (hitAreaRef.current && hitAreaRef.current.style.cursor !== cursor) {
      hitAreaRef.current.style.cursor = cursor;
    }
  };
  const [isPrevHovered, setIsPrevHovered] = useState(false);
  const [isNextHovered, setIsNextHovered] = useState(false);
  // What the box has on show (LightboxContent), kept here so the caption changes with it rather
  // than ahead of it. It belongs to one opening — each opening brings a new initialTransform, and
  // each close moves presenceKey on — so a value from an earlier one is left behind without an
  // effect to clear it, even if the lightbox reopens before its close has finished.
  const [shownState, setShownState] = useState<
    (ShownLayer & { presenceKey: number; from: TransformSnapshot | null }) | null
  >(null);
  const shown = shownState?.presenceKey === presenceKey && shownState.from === initialTransform ? shownState : null;
  const showLayer = useCallback(
    (index: number, ready: boolean) => setShownState({ presenceKey, from: initialTransform, index, ready }),
    [presenceKey, initialTransform]
  );
  const captionIndex = shown?.index ?? lightboxIndex;

  // The media itself is inert to clicks: live content inside it (a prototype) takes real hover and
  // shows its pressed states, so a click there must not also step or close. Stepping is the
  // prev/next buttons and the arrow keys; a click anywhere outside the media closes.
  const isOverMedia = (e: React.MouseEvent) =>
    Math.abs(e.clientX - window.innerWidth / 2) <= dimensions.width / 2 &&
    Math.abs(e.clientY - (window.innerHeight / 2 - LIGHTBOX_MEDIA_LIFT)) <= dimensions.height / 2;
  // The caption hangs off the media's bottom edge, and the buttons off the caption.
  const captionTop = `calc(50% - ${LIGHTBOX_MEDIA_LIFT}px + ${dimensions.height / 2}px + ${LIGHTBOX_CAPTION_GAP}px)`;
  // The caption and the buttons drift in under the media as it opens and fade out as it closes.
  // The box holds on its card until its item is ready (a live copy takes a few frames to load), so
  // the backdrop, the caption and the buttons wait for it too and set off with the box: a backdrop
  // fading in over a card that hasn't moved yet read as a blink before the open.
  const hasEntered = shown !== null;
  const belowMediaMotion = {
    initial: { opacity: 0, y: 4 },
    animate: exitTransform || !hasEntered ? { opacity: 0, y: 4 } : { opacity: 1, y: 0 },
    transition: {
      duration: exitTransform ? exitDuration : 0.4,
      ease: [0.77, 0, 0.175, 1] as const,
    },
    onUpdate: keepOnMainThread,
  };

  const handleMouseMove = (e: React.MouseEvent) => setCursorStyle(isOverMedia(e) ? 'default' : 'zoom-out');

  const handleMouseLeave = () => setCursorStyle('zoom-out');

  const handleClick = (e: React.MouseEvent) => {
    if (!isOverMedia(e)) closeLightbox();
  };

  return (
    <AnimatePresence
      key={presenceKey}
      initial={false}
      onExitComplete={onExitComplete}
    >
      {isOpen && (
        <div key="lightbox-layer">
          {/* Background overlay with opacity */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: hasEntered ? 1 : 0 }}
            style={{ willChange: 'opacity' }}
            exit={{ opacity: 0 }}
            transition={{
              duration: exitTransform ? exitDuration : 0.4,
              ease: [0.77, 0, 0.175, 1],
            }}
            className={`fixed inset-0 z-[70] cursor-zoom-out ${isDarkMode ? 'bg-zinc-950/90' : 'bg-stone-300/90'}`}
            onClick={closeLightbox}
            // Without it the backdrop blinks out as it lands and back in as it leaves — see
            // keepOnMainThread.
            onUpdate={keepOnMainThread}
          />

          {/* Lightbox content container */}
          <motion.div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 pointer-events-none"
            role="dialog"
            aria-modal="true"
            initial={false}
          >
            {/* Image container - positioned absolutely to allow animation without clipping */}
            <div
              ref={hitAreaRef}
              className="absolute inset-0 pointer-events-auto flex items-center justify-center"
              style={{ overflow: 'visible', cursor: 'default' }}
              onClick={handleClick}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
            >
              {/* Relative container sizes to LightboxContent only, lifted off centre to leave room
                  for the caption and buttons under it. z-10 keeps the media above the caption's
                  backdrop, whose wash reaches up past the 1rem gap into the media's bottom edge;
                  the caption comes later in the DOM and would otherwise paint over it. */}
              <div className="relative z-10" style={{ top: -LIGHTBOX_MEDIA_LIFT }}>
                <LightboxContent
                  items={normalizedItems}
                  index={lightboxIndex}
                  shown={shown}
                  onShow={showLayer}
                  initialTransform={initialTransform}
                  exitTransform={exitTransform}
                  exitDuration={exitDuration}
                  isDarkMode={isDarkMode}
                  dimensions={dimensions}
                  onContentReady={onContentReady}
                />
              </div>

              {/* Caption and buttons - one column fixed relative to the viewport so it doesn't move
                  during the open/close animation, hung off the media's bottom edge. The caption
                  is 19px, a step over the card's caption (~17.6px from 640px), so it holds its own
                  under the enlarged media rather than shrinking as the card opens. An item with
                  no caption keeps its line, so the buttons hold still as the lightbox steps; only
                  a caption that wraps (on a narrow window) pushes them down. */}
              <div
                className="fixed left-0 right-0 flex flex-col items-center pointer-events-none"
                style={{ top: captionTop }}
              >
                {(() => {
                  const caption = normalizedItems[captionIndex]?.caption?.trim();
                  if (!caption) return <div aria-hidden className="h-[27px]" />;
                  return (
                    <motion.div
                      className={`w-full min-h-[27px] text-center text-[19px] leading-[1.4] pointer-events-none ${isDarkMode ? '!text-white' : '!text-stone-700'}`}
                      style={{ fontFamily: "var(--font-crimson-pro), serif", fontWeight: 400, letterSpacing: "-0.015em", wordSpacing: "0.02em" }}
                      {...belowMediaMotion}
                    >
                      {/* The backdrop hugs the text, so it wraps an inline box rather than spanning
                          the full-width row; it fades and drifts with the caption it backs. */}
                      <span className="relative isolate inline-block">
                        <DescriptionBackdrop tint={isDarkMode ? DARK_SCRIM_TONE : LIGHT_SCRIM_TONE} />
                        <span className="relative z-10">{renderCaptionWithBadges(caption)}</span>
                      </span>
                    </motion.div>
                  );
                })()}

                {normalizedItems.length > 1 && (
                  <motion.div
                    className="relative z-20 flex justify-center pointer-events-none"
                    style={{ marginTop: LIGHTBOX_NAV_GAP }}
                    inert={!!exitTransform}
                    {...belowMediaMotion}
                  >
                    <div
                      className={NAV_PILL_CLASS}
                      style={{ backgroundColor: navFill(isDarkMode) }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); prevLightbox(); }}
                        onMouseEnter={() => setIsPrevHovered(true)}
                        onMouseLeave={() => setIsPrevHovered(false)}
                        disabled={isPrevDisabled}
                        className={`${NAV_BUTTON_CLASS} pl-[15px] pr-[11px] before:-left-3 before:right-0 rounded-l-full ${isPrevDisabled ? 'cursor-default' : 'cursor-pointer'}`}
                        style={navButtonColors(isDarkMode, isPrevDisabled, isPrevHovered)}
                        aria-label="Previous"
                      >
                        <ArrowLeft className={NAV_ICON_CLASS} strokeWidth={1.75} />
                      </button>
                      <span aria-hidden className={NAV_DIVIDER_CLASS} />
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); nextLightbox(); }}
                        onMouseEnter={() => setIsNextHovered(true)}
                        onMouseLeave={() => setIsNextHovered(false)}
                        disabled={isNextDisabled}
                        className={`${NAV_BUTTON_CLASS} pl-[11px] pr-[15px] before:left-0 before:-right-3 rounded-r-full ${isNextDisabled ? 'cursor-default' : 'cursor-pointer'}`}
                        style={navButtonColors(isDarkMode, isNextDisabled, isNextHovered)}
                        aria-label="Next"
                      >
                        <ArrowRight className={NAV_ICON_CLASS} strokeWidth={1.75} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
