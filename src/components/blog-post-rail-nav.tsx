"use client"

import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Undo2 } from 'lucide-react'
import { cn, prefersReducedMotion } from '@/lib/utils'
import { useToc } from '@/components/use-toc'
import { DescriptionBackdrop } from '@/components/ui/description-backdrop'
import {
  clearPaperHomeForwardNav,
  isPaperHomeForwardNav,
  markPaperBackNav,
} from '@/lib/paper-exit-transition'
import styles from './blog-post-rail-nav.module.css'

interface BlogPostRailNavProps {
  contentSelector?: string
}

// Section labels keep the TOC's own Crimson Pro. They are the only labels in the rail — Home is a
// bare icon here, so nothing else needs this. The weight is on the label's class (470 light, 450
// dark, as the text TOC), which an inline style here would override.
const TOC_LABEL_STYLE: React.CSSProperties = {
  fontFamily: 'var(--font-crimson-pro), serif',
  fontSize: '18px',
  letterSpacing: '-0.02em',
}

const RAIL_EXIT_MS = 180
const TITLE_HOVER_SESSION_MS = 2500

/**
 * Home + table of contents for 820–1200px and 1362.5–1520px.
 *
 * At 1200–1362.5px and from 1520px this is the fixed text sidebar; below 820px it's the hamburger
 * overlay. Below 1200px --sidebar-w collapses to 0px, and from 1362.5px the centred sheet's left
 * margin is too narrow for the text sidebar until 1520px, so in both there is no gutter wide enough
 * for a text rail — the outline collapses to tick marks that expand on hover, and Home becomes a
 * ghost icon button sitting above them. Up to 1024px it floats over the full-bleed paper, under the
 * top navbar, whose logo is Home there, so the rail is the outline alone; from there it sits on the
 * drafting grid in the sheet's left margin, close to the sheet's edge.
 *
 * Everything floats over body copy, which is why the labels carry DescriptionBackdrop.
 */
export default function BlogPostRailNav({ contentSelector }: BlogPostRailNavProps) {
  const router = useRouter()
  const { items, activeId, goTo } = useToc(contentSelector)
  const railNavRef = useRef<HTMLDivElement>(null)
  const exitAnimationRef = useRef<Animation | null>(null)
  const exitTimerRef = useRef<number | null>(null)
  const titleHoverSessionTimerRef = useRef<number | null>(null)
  const isLeavingRef = useRef(false)
  const hasHoveredTitleRef = useRef(false)
  const [showTitlesInstantly, setShowTitlesInstantly] = useState(false)

  // CSS reads the Home-origin attribute before first paint. Clear its one-navigation lifetime once
  // the entrance has had time to finish; animationend normally clears it sooner. The fallback also
  // covers viewports where this rail is hidden and reduced-motion users, where no animation fires.
  useEffect(() => {
    if (!isPaperHomeForwardNav()) return
    // Intentionally let this short fallback survive an early unmount so the session signal cannot
    // leak into a later, unrelated navigation.
    // 950ms rather than the rail's own 350: between 1200px and the centred breakpoint the post's
    // whole entrance is retimed under this attribute (blog-post.module.css) and runs to ~850ms, and
    // dropping it sooner would move those animations' delays while they were still playing.
    window.setTimeout(clearPaperHomeForwardNav, 950)
  }, [])

  useEffect(() => () => {
    if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current)
    if (titleHoverSessionTimerRef.current) window.clearTimeout(titleHoverSessionTimerRef.current)
    exitAnimationRef.current?.cancel()
  }, [])

  const handleHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // Preserve native new-tab/window behavior without leaving this document in a navigation state.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

    event.preventDefault()
    if (isLeavingRef.current) return
    isLeavingRef.current = true

    const railNav = railNavRef.current
    if (!railNav || prefersReducedMotion()) {
      markPaperBackNav()
      router.push('/')
      return
    }

    // Capture the presentation values before markPaperBackNav changes the pre-paint attribute and
    // potentially cancels an in-progress entrance. A quick reversal therefore softens from the
    // rail's exact current opacity and blur instead of flashing to its settled state first.
    const computedStyle = window.getComputedStyle(railNav)
    const currentOpacity = computedStyle.opacity
    const currentFilter = computedStyle.filter

    markPaperBackNav()

    let hasNavigated = false
    const navigateHome = () => {
      if (hasNavigated) return
      hasNavigated = true
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current)
      router.push('/')
    }

    try {
      exitAnimationRef.current = railNav.animate(
        [
          { opacity: currentOpacity, filter: currentFilter },
          { opacity: '0', filter: 'blur(4px)' },
        ],
        {
          duration: RAIL_EXIT_MS,
          easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          fill: 'forwards',
        }
      )
    } catch {
      navigateHome()
      return
    }
    railNav.style.pointerEvents = 'none'
    exitAnimationRef.current.onfinish = navigateHome
    exitTimerRef.current = window.setTimeout(navigateHome, RAIL_EXIT_MS + 100)
  }

  // The rail's titles share one reveal session: the first costs the full intentional reveal, the
  // rest behave like adjacent tooltips. Home used to prime this, back when it revealed a label of
  // its own. It no longer does, so it no longer opens a session the reader has seen nothing of.
  const handleTitleMouseEnter = () => {
    if (titleHoverSessionTimerRef.current) {
      window.clearTimeout(titleHoverSessionTimerRef.current)
      titleHoverSessionTimerRef.current = null
    }

    setShowTitlesInstantly(hasHoveredTitleRef.current)
    hasHoveredTitleRef.current = true
  }

  const handleTitleMouseLeave = () => {
    if (titleHoverSessionTimerRef.current) {
      window.clearTimeout(titleHoverSessionTimerRef.current)
    }
    titleHoverSessionTimerRef.current = window.setTimeout(() => {
      hasHoveredTitleRef.current = false
      setShowTitlesInstantly(false)
      titleHoverSessionTimerRef.current = null
    }, TITLE_HOVER_SESSION_MS)
  }

  return (
    <div
      ref={railNavRef}
      onAnimationEnd={(event) => {
        if (event.currentTarget === event.target) clearPaperHomeForwardNav()
      }}
      className={cn(
        styles.railNav,
        showTitlesInstantly && styles.titlesInstant,
        // From 1024px the rail hangs off the sheet's left edge (below), its 56px hit area ending
        // 8px short of it so hovering the sheet's edge never lights the ticks. The sheet band's
        // 88px margin (SHEET_LEFT in src/lib/breakpoints.ts) is sized to hold it 24px in.
        // It comes back from 1362.5px to 1520px, where the sheet has centred but its left margin
        // (181–220px) can't yet hold the text sidebar — see SIDEBAR_RETURN_BREAKPOINT in
        // src/lib/breakpoints.ts. Its 80px reach fits there with room to spare.
        'hidden min-[820px]:flex paper:hidden min-[1362.5px]:flex min-[1520px]:hidden',
        // Vertically centred so the cluster stays reachable at any scroll position without being
        // fixed to an edge. Over the full-bleed paper below 1024px it is 24px from the viewport
        // edge. On the grid in the sheet's left margin, from 1024px, it keeps to the sheet instead,
        // its marks ending 40px short of the sheet's edge, 49px with a tick fanned out on hover, so
        // it reads as the paper's margin rather than the screen's: held to the screen's edge, it
        // drifted 130-170px off the centred sheet as the margin opened past 1362.5px. Across the
        // sheet band the two agree, so it holds still as the sheet arrives.
        // Below 1024px it isn't fixed but absolute, inside the viewport-tall sticky box the layout
        // gives it on the paper — the same place on screen, except that it leaves with the paper
        // when the paper scrolls up off the reveal footer (blog-post-layout.tsx). That box passes
        // no pointer events, so the rail takes them back.
        'absolute sheet:fixed left-2 min-[820px]:left-6 sheet:left-[calc(var(--paper-left)_-_64px)] top-1/2 -translate-y-1/2 z-60 pointer-events-auto',
        'flex-col items-start gap-5'
      )}
      aria-label="Post navigation"
    >
      {/* Home — the third of three Home affordances (sidebar, navbar logo, here). All must flag the
          departure as backwards, or this one would slide a fresh sheet in while the others slide
          the current one out. Only on the sheet: below 1024px the navbar's logo is already on
          screen above the rail and does the same job, and the cluster's gap goes with it. */}
      <Link
        href="/"
        onClick={handleHomeClick}
        aria-label="Back to home"
        className={cn(
          // 64x48 of hit area, laid out as the old 56x32: the negative margins give the extra back to
          // the cluster, so the glyph and the gap to the ticks stay where they were.
          'hidden sheet:flex h-12 w-16 -my-2 -ml-2 items-center rounded-full pl-4',
          // The ≥1200px sidebar Home link's colour, a step darker in light mode: there a lone 16px
          // glyph on the drafting grid read fainter than that link's word in the same stone-400.
          // In dark mode they match. The glyph carries the hover by itself; no hover background
          // behind it, since a tint under a 16px mark and the mark's own colour change are two
          // signals for one state.
          '!not-italic !no-underline !text-stone-500 dark:!text-zinc-400',
          'hover:!text-rose-700 active:!text-rose-800 dark:hover:!text-rose-400 dark:active:!text-rose-500',
          'motion-safe:active:scale-[0.97]',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600/60 dark:focus-visible:ring-rose-300/60 focus-visible:ring-offset-1 focus-visible:ring-offset-background'
        )}
        style={{
          transition: 'color 300ms ease-out, scale 150ms cubic-bezier(0.23, 1, 0.32, 1)',
        }}
      >
        {/* The box is hit area, not a drawn shape; its right edge lines up with the tick rows', so
            the whole cluster answers to one reach. */}
        <Undo2 className="size-4 flex-shrink-0 -translate-y-px" aria-hidden />
      </Link>

      {/* A continuous 14px row pitch keeps the ticks reading as one dense stroke pattern. Each row
          owns the full pitch and the horizontal space up to its label, maximizing the hit target
          without changing the marks' visual spacing or introducing overlapping targets. */}
      {items.length > 0 && (
        <nav
          aria-label="Table of contents"
          onMouseLeave={handleTitleMouseLeave}
          className={cn(
            styles.rail,
            'flex flex-col items-start gap-0 py-1 pl-2'
          )}
        >
          {items.map(({ id, text }) => {
            const isActive = activeId === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => goTo(id)}
                onMouseEnter={handleTitleMouseEnter}
                aria-current={isActive ? 'true' : undefined}
                className={cn(
                  styles.tickRow,
                  isActive && styles.tickRowActive,
                  // The 56px box expands the hover/click target to the right. CSS centers the
                  // resting tick on the Undo icon's 16px axis, then keeps its left edge anchored so
                  // hover widths expand rightward. The label stays at the former 44px edge. A 14px
                  // height fills the complete row pitch, so neighboring targets remain contiguous.
                  'relative -ml-2 flex h-[14px] w-14 cursor-pointer items-center rounded-sm',
                  // No press scale here: pressing scales the label alone (blog-post-rail-nav.module.css).
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600/60 dark:focus-visible:ring-rose-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background'
                )}
              >
                {/* Above the labels: a hovered label's backdrop reaches 24-40px left of its text,
                    over the ticks, and would otherwise wash out the hovered one's rose. */}
                <span aria-hidden className={cn(styles.tick, isActive && styles.tickActive, 'z-10')} />
                <span
                  className={cn(
                    styles.reveal,
                    'absolute left-11 top-1/2 isolate whitespace-nowrap text-left font-[470] dark:font-[450]',
                    isActive ? 'text-stone-800 dark:text-zinc-100' : 'text-stone-500 dark:text-zinc-400'
                  )}
                  style={TOC_LABEL_STYLE}
                >
                  <DescriptionBackdrop />
                  <span className="relative z-10">{text}</span>
                </span>
              </button>
            )
          })}
        </nav>
      )}
    </div>
  )
}
