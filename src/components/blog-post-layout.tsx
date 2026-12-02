"use client"

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { startInterruptibleScroll } from '@/lib/interruptible-scroll'
import Link from 'next/link'
import { ArrowUp, ChevronLeft, ChevronRight, Undo2 } from 'lucide-react'
import styles from './blog-post.module.css'
import BlogPostHeader from '@/components/blog-post-header'
import BlogPostToc from '@/components/blog-post-toc'
import BlogPostRailNav from '@/components/blog-post-rail-nav'
import useScrollDepth from '@/components/use-scroll-depth'
import PaperGridBackground from '@/components/ui/paper-grid-background'
import PaperExitSheet from '@/components/ui/paper-exit-sheet'
import Dinkus from '@/components/ui/dinkus'
import { DescriptionBackdrop } from '@/components/ui/description-backdrop'
import RevealFooter, { RevealBand, RevealDesk, RevealFooterText, revealPaperClassName } from '@/components/ui/reveal-footer'
import { PROJECTS } from '@/lib/projects'
import {
  isBlogPostMaskNavigation,
  requestBlogPostMaskNavigation,
  type BlogPostMaskDirection,
} from '@/lib/blog-post-mask-transition'
import {
  markPaperBackNav,
  isPaperBackNav,
  clearPaperBackNav,
  isPageReload,
  clearPageReload,
  shouldSkipPaperPageTransition,
} from '@/lib/paper-exit-transition'

// The last thing the entrance in blog-post.module.css finishes is the underlay retiring — a 500ms
// fade that starts on the sheet's 400ms landing frame, done by 900ms. (Content reveal ends
// earlier, at 650ms.)
// Once that has run, the entrance classes are inert *unless* a media query flips their computed
// animation-name from `none` back to a real name, which is exactly what crossing the 640px
// breakpoint does: the phone block suppresses all of them below that width, so resizing back up
// replayed the whole entrance — the empty sheet slid in again and every content block re-hid.
// Pinning .paperNoEntrance once this elapses makes the entrance run once per page load, full stop.
const ENTRANCE_TOTAL_MS = 1000

interface BlogPostLayoutProps {
  children: React.ReactNode
  slug?: string
  subtitle?: string
  title: string
}

interface ProjectNavigation {
  previousProject?: {
    slug: string
    title: string
    description: string
  }
  nextProject?: {
    slug: string
    title: string
    description: string
  }
}

function getProjectNavigation(slug?: string): ProjectNavigation {
  if (!slug) return {}
  
  const currentIndex = PROJECTS.findIndex(p => p.slug === slug)
  if (currentIndex === -1) return {}
  
  const previousProject = currentIndex > 0 ? PROJECTS[currentIndex - 1] : undefined
  const nextProject = currentIndex < PROJECTS.length - 1 ? PROJECTS[currentIndex + 1] : undefined
  
  return {
    previousProject: previousProject ? {
      slug: previousProject.slug,
      title: previousProject.title,
      description: previousProject.description
    } : undefined,
    nextProject: nextProject ? {
      slug: nextProject.slug,
      title: nextProject.title,
      description: nextProject.description
    } : undefined
  }
}

// Helper function to prevent widows by wrapping last two words
function preventWidow(text: string): React.ReactNode {
  const words = text.split(' ')
  if (words.length <= 2) return text
  
  const lastTwoWords = words.slice(-2).join(' ')
  const restOfText = words.slice(0, -2).join(' ')
  
  return (
    <>
      {restOfText && `${restOfText} `}
      <span style={{ whiteSpace: 'nowrap' }}>{lastTwoWords}</span>
    </>
  )
}

type ProjectNavigationHandler = (
  event: React.MouseEvent<HTMLAnchorElement>,
  href: string,
  direction: BlogPostMaskDirection
) => void

// The Previous/Next pair, which the post ends on: the layout puts it in the reveal footer under the
// paper, at every width. Rendered twice, as the reveal footer is (ui/reveal-footer): `tabIndex` is
// for the on-screen copy, which comes before the article in the document and so keeps its links out
// of the tab order.
function ProjectNavigationLinks({
  previousProject,
  nextProject,
  onNavigate,
  tabIndex,
}: ProjectNavigation & { onNavigate: ProjectNavigationHandler; tabIndex?: number }) {
  const previousTextRef = useRef<HTMLDivElement>(null)
  const nextTextRef = useRef<HTMLDivElement>(null)

  return (
    // Below 640px each link is just its one-line label, a 21px-tall target. Each carries py-3
    // there, cancelled by an equal negative margin, which takes the target to 45px without moving
    // the label or the rows around it — the same trade the home footer's social links make. From
    // 640px the description joins the link and makes the target tall enough on its own.
    // The footer sits on the drafting grid at every width, so each link's text carries
    // DescriptionBackdrop to wash the lines out from under it. The wash is fit to the text's own
    // lines (fitTo) rather than to the half-row the link fills: below 640px it hugs the one-word
    // label, and from 640px the rectangle the kicker and the description's lines make, where the
    // block they sit in runs the full half-row as soon as the description wraps. Inside the hit
    // padding as well, so the tap target never widens it.
    // Below 640px, where the label stands alone, it takes the post body's colour (.mdxContent p in
    // blog-post.module.css: stone-600, or zinc-300 at 80% in dark); from 640px it's the quieter
    // kicker over the description.
    // Below 640px the chevron sits in the row beside the label, and the box is pulled 12px out
    // past the column with a negative margin, rather than the label being translated over its
    // chevron: iOS Safari clips text translated past its box at the box's edge, which cut the
    // front off the N in "Next". From 640px the chevron is absolute again, hanging off the edge.
    <div className="flex justify-between items-start gap-8">
      {/* Previous Project */}
      {previousProject ? (
        <Link
          href={`/${previousProject.slug}`}
          className="flex-1 group cursor-pointer py-3 -my-3 sm:py-0 sm:my-0"
          style={{ textDecoration: 'none' }}
          onClick={(event) => onNavigate(event, `/${previousProject.slug}`, 'previous')}
          tabIndex={tabIndex}
        >
          {/* Pressing presses the words and their wash together, anchored at the outer edge
              (left here, right for Next), not the half-width link about its middle. */}
          <div
            className="relative isolate w-fit -ml-3 sm:ml-0 origin-left motion-safe:group-active:scale-[0.98]"
            style={{ transition: 'scale 150ms cubic-bezier(0.23, 1, 0.32, 1)' }}
          >
            <DescriptionBackdrop fitTo={previousTextRef} />
            <div ref={previousTextRef} className="relative z-10">
              <div className="text-[calc(14*var(--text-px))] max-sm:text-[rgb(87_83_78)] max-sm:dark:text-[rgb(212_212_216/0.8)] sm:text-stone-500 sm:dark:text-zinc-400 group-hover:!text-rose-700 group-active:!text-rose-800 dark:group-hover:!text-rose-400 dark:group-active:!text-rose-500 transition-colors duration-150 font-[400] sm:font-normal not-italic mb-0 sm:mb-1.5 sm:opacity-80 font-sans">
                <span className="relative inline-flex items-center">
                  <ChevronLeft
                    className="shrink-0 mr-1 sm:mr-0 sm:absolute sm:-left-4 size-4 sm:size-3.5 text-stone-400 dark:text-zinc-500 group-hover:!text-rose-700 group-active:!text-rose-800 dark:group-hover:!text-rose-400 dark:group-active:!text-rose-500 opacity-80 sm:opacity-0 blur-none sm:blur-[1px] sm:translate-x-1 transition-colors duration-150 motion-safe:transition-[color,opacity,filter,translate] motion-safe:duration-[150ms,300ms,300ms,300ms] motion-safe:ease-out sm:group-hover:opacity-100 sm:group-hover:blur-none sm:group-hover:translate-x-0 sm:group-active:opacity-100 sm:group-active:blur-none sm:group-active:translate-x-0 sm:group-focus-visible:opacity-100 sm:group-focus-visible:blur-none sm:group-focus-visible:translate-x-0 sm:motion-reduce:opacity-100 sm:motion-reduce:blur-none sm:motion-reduce:translate-x-0"
                    aria-hidden
                  />
                  <span className="relative z-10">
                    Previous
                  </span>
                </span>
              </div>
              <p
                className="hidden sm:block mt-0 not-italic project-nav-description transition-colors duration-150 group-hover:!text-rose-700 group-active:!text-rose-800 dark:group-hover:!text-rose-400 dark:group-active:!text-rose-500"
                style={{ fontFamily: 'var(--font-crimson-pro), serif', fontSize: 'calc(19 * var(--text-px))', fontWeight: 450, lineHeight: '130%', letterSpacing: '-0.02em', textWrap: 'balance' }}
              >
                {preventWidow(previousProject.description)}
              </p>
            </div>
          </div>
        </Link>
      ) : (
        <div className="flex-1" />
      )}

      {/* Next Project */}
      {nextProject ? (
        <Link
          href={`/${nextProject.slug}`}
          className="flex-1 text-right group cursor-pointer py-3 -my-3 sm:py-0 sm:my-0"
          style={{ textDecoration: 'none' }}
          onClick={(event) => onNavigate(event, `/${nextProject.slug}`, 'next')}
          tabIndex={tabIndex}
        >
          <div
            className="relative isolate w-fit ml-auto -mr-3 sm:mr-0 origin-right motion-safe:group-active:scale-[0.98]"
            style={{ transition: 'scale 150ms cubic-bezier(0.23, 1, 0.32, 1)' }}
          >
            <DescriptionBackdrop fitTo={nextTextRef} />
            <div ref={nextTextRef} className="relative z-10">
              <div className="text-[calc(14*var(--text-px))] max-sm:text-[rgb(87_83_78)] max-sm:dark:text-[rgb(212_212_216/0.8)] sm:text-stone-500 sm:dark:text-zinc-400 group-hover:!text-rose-700 group-active:!text-rose-800 dark:group-hover:!text-rose-400 dark:group-active:!text-rose-500 transition-colors duration-150 font-[400] sm:font-normal not-italic mb-0 sm:mb-1.5 sm:opacity-80 font-sans">
                <span className="relative inline-flex items-center justify-end">
                  <span className="relative z-10">
                    Next
                  </span>
                  <ChevronRight
                    className="shrink-0 ml-1 sm:ml-0 sm:absolute sm:-right-4 size-4 sm:size-3.5 text-stone-400 dark:text-zinc-500 group-hover:!text-rose-700 group-active:!text-rose-800 dark:group-hover:!text-rose-400 dark:group-active:!text-rose-500 opacity-80 sm:opacity-0 blur-none sm:blur-[1px] sm:-translate-x-1 transition-colors duration-150 motion-safe:transition-[color,opacity,filter,translate] motion-safe:duration-[150ms,300ms,300ms,300ms] motion-safe:ease-out sm:group-hover:opacity-100 sm:group-hover:blur-none sm:group-hover:translate-x-0 sm:group-active:opacity-100 sm:group-active:blur-none sm:group-active:translate-x-0 sm:group-focus-visible:opacity-100 sm:group-focus-visible:blur-none sm:group-focus-visible:translate-x-0 sm:motion-reduce:opacity-100 sm:motion-reduce:blur-none sm:motion-reduce:translate-x-0"
                    aria-hidden
                  />
                </span>
              </div>
              <p
                className="hidden sm:block mt-0 not-italic project-nav-description transition-colors duration-150 group-hover:!text-rose-700 group-active:!text-rose-800 dark:group-hover:!text-rose-400 dark:group-active:!text-rose-500"
                style={{ fontFamily: 'var(--font-crimson-pro), serif', fontSize: 'calc(19 * var(--text-px))', fontWeight: 450, lineHeight: '130%', letterSpacing: '-0.02em', textWrap: 'balance' }}
              >
                {preventWidow(nextProject.description)}
              </p>
            </div>
          </div>
        </Link>
      ) : (
        <div className="flex-1" />
      )}
    </div>
  )
}

// The paper entrance (sheet settles onto the stack about its right edge with a blur-in, then
// content is revealed on the landing frame) is defined entirely in blog-post.module.css. It has no dynamic inputs, so
// CSS can run it on the first painted frame instead of waiting for the JS bundle to download and
// hydrate — which is what used to gate this page's First Contentful Paint. See the comment block
// at the top of that stylesheet.
//
// The departing sheet (backwards navigation, footer Previous or sidebar Home) is still
// Framer-driven: it's triggered by an interaction, so it's post-hydration by definition and costs
// nothing at load. It is ui/paper-exit-sheet, shared with app/page.tsx so both exits feel
// identical, its pacing in src/lib/paper-exit-transition.ts.

export default function BlogPostLayout({ children, slug, title, subtitle }: BlogPostLayoutProps) {
  const { previousProject, nextProject } = getProjectNavigation(slug)
  const [showBackToTop, setShowBackToTop] = useState(false)
  // True from the click until the smooth scroll it starts is over. The button would otherwise stay
  // up for the whole ride back, until scrollY finally drops past 300 — it leaves on the click
  // instead, the way a TOC entry takes the highlight on the click rather than on arrival. If the
  // reader interrupts the scroll partway, this clears and the scroll position decides again.
  const [scrollingToTop, setScrollingToTop] = useState(false)
  const [viewportTall, setViewportTall] = useState(false)
  // Backwards navigation (footer "Previous" or sidebar "Home"): instead of a new paper sliding in,
  // the current top sheet lifts away about its right edge, revealing this post's content already
  // sitting on the paper underneath. The CSS half of that branch reads the <html> attribute directly on the
  // first frame; this state only decides whether to mount the departing sheet, which is a
  // post-hydration concern, so reading it in an effect is fine (and keeps SSR output from ever
  // branching on client-only state).
  const [exitEntrance, setExitEntrance] = useState(false)
  const [exitDone, setExitDone] = useState(false)
  const [maskSuppressedSlug, setMaskSuppressedSlug] = useState<string | null>(null)
  // Refresh: the reader is put back where they were, so the entrance sits the load out. Keyed by
  // slug for the same reason maskSuppressedSlug is — this only describes the document's first
  // route, and a later client-side navigation out of it should animate normally.
  const [reloadSuppressedSlug, setReloadSuppressedSlug] = useState<string | null>(null)
  // Keyed by slug for the same reason maskSuppressedSlug is: this component survives client-side
  // navigation between posts, so a bare boolean would carry one post's settled state into the next
  // one and suppress its entrance. On a slug change the comparison below fails on the first render,
  // before the effect has even re-armed the timer.
  const [settledSlug, setSettledSlug] = useState<string | null>(null)
  const cancelBackToTopRef = useRef<(() => void) | null>(null)

  // Reports each quarter of the study the reader reaches, once per document. Keyed on slug, so a
  // client-side navigation to the next post starts its own count rather than continuing this one's.
  useScrollDepth(slug)

  useEffect(() => {
    // Latched once per post after hydration on purpose: the server can't see these signals, and the
    // <html> attributes behind them are cleared right after (below), so they can't be read in render.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (isPaperBackNav()) setExitEntrance(true)
    if (isPageReload()) setReloadSuppressedSlug(slug ?? null)
    if (isBlogPostMaskNavigation()) setMaskSuppressedSlug(slug ?? null)
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [slug])

  // Release the <html> attribute as soon as the suppression class above it has committed. It has to
  // go before the next forward navigation — otherwise that page's entrance would be suppressed too —
  // but it must not go while it is the *only* thing suppressing this one: clearing it flips every
  // entrance animation's computed name from `none` back to a real name, which is how CSS starts an
  // animation. Doing that at the end of the exit made the empty sheet slide straight back in and
  // re-hid all the content. Keyed on exitEntrance so it runs strictly after that render commits.
  useEffect(() => {
    if (exitEntrance) clearPaperBackNav()
  }, [exitEntrance])

  // Same handoff for the reload attribute, and it matters more here: it is set on <html> by an
  // inline script that only runs on a full document load, so nothing else would ever take it off
  // and the next post reached from this one would inherit the suppression.
  useEffect(() => {
    if (reloadSuppressedSlug !== null) clearPageReload()
  }, [reloadSuppressedSlug])

  // See ENTRANCE_TOTAL_MS: retire the entrance classes once they've played, so a later viewport
  // change across 640px can't re-arm them. A timer rather than an animationend listener because the
  // phone and reduced-motion cases never fire one — there the entrance is `none` from the start and
  // this just settles after the same delay. The class it adds is a visual no-op at this point: both
  // decorative sheets have already animated to the state it pins them at.
  useEffect(() => {
    const id = window.setTimeout(() => setSettledSlug(slug ?? null), ENTRANCE_TOTAL_MS)
    return () => window.clearTimeout(id)
  }, [slug])

  useEffect(() => {
    const update = () => {
      setShowBackToTop(window.scrollY > 300)
      setViewportTall(window.innerHeight > 700)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update, { passive: true })
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  useEffect(() => {
    return () => cancelBackToTopRef.current?.()
  }, [])

  const handleBackToTop = useCallback(() => {
    cancelBackToTopRef.current?.()
    setScrollingToTop(true)
    cancelBackToTopRef.current = startInterruptibleScroll(0, () => setScrollingToTop(false))
  }, [])

  const hasProjectNavigation = Boolean(previousProject || nextProject)

  const handleProjectNavigation: ProjectNavigationHandler = (event, href, direction) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) return

    if (!shouldSkipPaperPageTransition()) {
      if (direction === 'previous') markPaperBackNav()
      return
    }

    event.preventDefault()
    requestBlogPostMaskNavigation(href, direction)
  }

  return (
    <>
      {/* Top-edge fade overlay */}
      <div
        aria-hidden
        className={cn('fixed top-0 left-0 right-0 z-40 pointer-events-none', styles.mobileTopFade)}
        style={{
          height: '80px',
          background: 'var(--blog-top-fade-gradient, linear-gradient(to bottom, var(--top-fade-from) 0%, transparent 100%))',
        }}
      />

      {/* Fixed side nav: back + TOC, from the paper breakpoint up. Its box is the --sidebar-w strip
          just left of the sheet, which is the viewport's left edge until wide screens centre the
          sheet (globals.css) — from there it travels with the sheet instead of staying behind.
          It steps aside from 1362.5px, where the sheet first centres and its left margin is too
          narrow for the labels, and returns at 1520px (SIDEBAR_RETURN_BREAKPOINT in
          src/lib/breakpoints.ts), where that margin is back to the 220px it has here at 1200.
          From 1520px, beside the centred sheet, its text is set flush right, ending 40px short of
          the sheet, where the compact rail's marks end too, so it reads as the sheet's margin.
          Flush left from the strip's own edge, it kept to the screen instead: 164-224px from the
          sheet, its labels' ragged ends anywhere from 26 to 161px off it depending on the post.
          Up to 1362.5px it stays flush left, 56px in. */}
      <aside
        className={cn(
          'hidden paper:block min-[1362.5px]:hidden min-[1520px]:block fixed left-[calc(var(--paper-left)_-_var(--sidebar-w))] min-[1520px]:w-[var(--sidebar-w)] top-0 bottom-0 z-60 pointer-events-none',
          styles.sidebarEntrance
        )}
        aria-label="Post navigation"
      >
        {/* Background layer at 10% opacity */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to right, var(--gradient-bg) 25%, var(--gradient-transparent))',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            maskImage: 'linear-gradient(to right, #000 50%, transparent)',
            WebkitMaskImage: 'linear-gradient(to right, #000 50%, transparent)',
            opacity: 0.1,
          }}
        />
        <div className="relative flex flex-col gap-6 pt-[240px] pl-14 min-[1520px]:items-end min-[1520px]:pl-0 min-[1520px]:pr-10 pointer-events-auto">
          <Link
            href="/"
            className="flex items-center gap-2 w-fit text-sm font-[460] !not-italic !no-underline !text-stone-400 dark:!text-zinc-400 hover:!text-rose-700 active:!text-rose-800 dark:hover:!text-rose-400 dark:active:!text-rose-500 motion-safe:active:scale-[0.97] px-3 py-2 -mx-3 -my-2 rounded"
            style={{
              transition: 'color 300ms ease-out, scale 150ms cubic-bezier(0.23, 1, 0.32, 1)',
            }}
            aria-label="Back to home"
            onClick={markPaperBackNav}
          >
            <Undo2 className="size-4 flex-shrink-0 -translate-y-px" strokeWidth={1.75} />
            Home
          </Link>
          <BlogPostToc className="mt-2" />
          {/* Back to top sits just under the outline, as far below it as Home is above it: the
              gap-6 plus its own 8px of padding, which -mb-2 alone doesn't pull back. */}
          <button
            type="button"
            onClick={handleBackToTop}
            className={cn(
              'flex items-center gap-2 w-fit whitespace-nowrap text-sm font-[460] text-stone-400 dark:text-zinc-400 hover:text-rose-700 active:text-rose-800 dark:hover:text-rose-400 dark:active:text-rose-500 motion-safe:active:scale-[0.97] cursor-pointer pointer-events-auto px-3 py-2 -mx-3 -mb-2 rounded',
              showBackToTop && viewportTall && !scrollingToTop
                ? 'opacity-100 blur-none'
                : 'opacity-0 blur-[4px] pointer-events-none'
            )}
            style={{
              transition: 'color 300ms ease-out, opacity 300ms ease-out, filter 300ms ease-out, scale 150ms cubic-bezier(0.23, 1, 0.32, 1)',
            }}
            aria-label="Back to top"
          >
            <ArrowUp className="size-4 flex-shrink-0" strokeWidth={1.75} />
            Back to top
          </button>
        </div>
      </aside>

      <div
        className={cn(
          // A one-column grid rather than a flex column, for the reveal footer: the page in the
          // first row, the footer in the second, and RevealDesk sharing the footer's cell while
          // sitting before the paper in the DOM (see ui/reveal-footer). minmax(0, 1fr) holds the
          // column to the viewport; a plain auto column would widen to the carousel's track.
          'w-full min-h-screen overflow-x-clip grid grid-cols-[minmax(0,1fr)] grid-rows-[1fr_auto] relative',
          (exitEntrance ||
            maskSuppressedSlug === slug ||
            reloadSuppressedSlug === slug ||
            settledSlug === (slug ?? null)) &&
            styles.paperNoEntrance,
          maskSuppressedSlug === slug && styles.maskContentEntrance
        )}
      >
        <PaperGridBackground />

        {/* The strip of desk across the foot of the screen below 1024px, which goes with the
            reveal footer. Up here rather than with RevealFooter after the paper, so it is in the
            first of the HTML to arrive. See ui/reveal-footer. */}
        {hasProjectNavigation && <RevealBand />}

        {/* Dummy paper: static sheet already in place at the paper's rest position, sitting beneath
            everything else so the entrance reads as a new paper landing on an existing stack rather
            than materializing out of nothing. Once the real paper (same rect, same shadow) lands on
            top of it, it's fully redundant — left at full opacity, its shadow would sit exactly
            underneath the real paper's identical shadow and compound into a darker edge than either
            shadow alone, so it fades out as soon as the real content is revealed. Its timing is in
            blog-post.module.css (.paperUnderlay), keyed off the same 500ms landing frame. */}
        <div
          aria-hidden
          className={cn('absolute inset-0 sheet:top-[100px]', styles.paperUnderlay)}
          style={{
            backgroundColor: 'var(--paper-bg)',
            boxShadow: 'var(--paper-box-shadow)',
            marginLeft: 'var(--paper-left)',
            maxWidth: 'var(--paper-max-w)',
          }}
        />

        {/* From 1024px, holds the desk still while the sheet slides up off the reveal footer, where
            the desk's own grid can't hold itself (no scroll-driven animations; see ui/reveal-footer).
            Here, between the desk's own grid and the paper, so it paints under the sheet. */}
        {hasProjectNavigation && <RevealDesk />}

        {/* The reveal footer as it is seen, at every width: fixed to the foot of the screen, here
            between the desk and the paper so the paper slides off it rather than taking it along,
            through the reveal and through an overscroll past the end. Its place in the reading
            order is RevealFooter, after the paper. See ui/reveal-footer. */}
        {hasProjectNavigation && (
          <RevealFooterText fromSheet className={styles.contentBlurRevealItem}>
            <ProjectNavigationLinks
              previousProject={previousProject}
              nextProject={nextProject}
              onNavigate={handleProjectNavigation}
              tabIndex={-1}
            />
          </RevealFooterText>
        )}

        {/* Real paper: holds the actual header and content, floats after sidebar at ≥1500px. This
            element and its content wrapper are never transformed or faded — transform, filter, and
            opacity below 1 create stacking contexts that would trap descendants (e.g. the carousel's
            z-[50]) below page-level fixed overlays like the top-edge fade regardless of their own
            z-index. The settle visual therefore lives on a separate, disposable overlay below,
            which covers this element while it travels.
            This element is never hidden: it and its text are what FCP and LCP are measured on, so
            anything that withheld them until JS ran would be measuring the bundle, not the page.
            paper-grid-bottom composites the drafting grid into this element's own background below
            1024px, where the full-bleed paper leaves PaperGridBackground nothing to peek out of. It
            has to be a background rather than a child layer precisely because this element isn't a
            stacking context — see globals.css. When the reveal footer below is there, the grid is
            on it instead and revealPaperClassName takes it off the paper; the class stays
            regardless, as the hook other components find the paper by. */}
        <div
          className={cn(
            'paper-grid-bottom row-start-1 col-start-1 sheet:mt-[100px] overflow-x-clip relative',
            styles.paperSurface,
            hasProjectNavigation && revealPaperClassName
          )}
          style={{ backgroundColor: 'var(--paper-bg)', boxShadow: 'var(--paper-box-shadow)', marginLeft: 'var(--paper-left)', maxWidth: 'var(--paper-max-w)' }}
        >
          {/* Compact rail: Home + tick-mark TOC, for 820–1200px and 1362.5–1520px, where there is
              no gutter for the text sidebar below — see blog-post-rail-nav.tsx. Below 1024px it is
              the TOC alone, the navbar's logo standing in for its Home.
              It sits on the paper, in a sticky box spanning it, because below 1024px it belongs to
              the paper rather than to the screen: when the paper's bottom edge scrolls up off the
              reveal footer, the box runs out of paper and is pushed up with it, so the rail leaves
              at the paper's pace instead of hanging over the footer. Sticky rather than measured,
              so it moves on the compositor in step with the scroll. The box is the paper that can
              be seen: the screen (dvh, the visible viewport) less the strip of desk held across
              its foot (--reveal-band-h, ui/reveal-footer), so the rail centres on that, and the
              box starts to go up just as the paper's edge comes up off the strip.
              From 1024px the rail is fixed instead, which also takes it out of this element's
              overflow clip — it lives in the sheet's margin there, outside the paper.
              The box carries the rail's z-60 itself: a sticky element is always a stacking
              context, so the rail's own z-index only counts inside it, and without one here the
              carousel and everything else later on the paper would paint over the rail. */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="sticky top-0 h-[calc(100dvh_-_var(--reveal-band-h))] z-60">
              <BlogPostRailNav />
            </div>
          </div>
          {/* The paper's top margin over the title. Below the sheet the paper is full-bleed, its
              top edge the viewport's, with the navbar over it, so the margin rides the viewport
              width rather than stepping: 96px on a phone rising to 128px at the sheet, held from
              384px down (32px over 640px = 5vw; intercept 96px - 19.2px = 4.8rem). The navbar
              rides the same ramp at half the size, 48px to 64px (blog-post-mobile-menu.tsx), so
              the title always sits one bar's height clear of the bar. On the sheet it is 100px
              from the sheet's own edge until 1200px, then rises to 140px by 1500px. */}
          <div
            className="pt-[clamp(6rem,calc(5vw_+_4.8rem),8rem)] sheet:pt-[100px] paper:pt-[clamp(6.25rem,calc(13.333vw_-_3.75rem),8.75rem)]"
          >
              {/* --paper-center-offset (globals.css) is what keeps this column on the carousel's
                  centre line rather than the viewport's; without it the cards' bleed is lopsided,
                  reaching further past one side of the text than the other. */}
              <div className="px-6 sheet:px-0 sheet:ml-[calc(50vw_-_var(--content-w)_/_2_-_var(--paper-left)_+_var(--paper-center-offset))] sheet:w-[var(--content-w)]">
                {/* Header: title, then client and dates */}
                <div className={styles.contentBlurRevealItem}>
                  <BlogPostHeader title={title} subtitle={subtitle} />
                </div>

                {/* Content */}
                <div
                  className={cn(
                    styles.mdxContent,
                    'max-w-[var(--content-w)] mx-auto',
                    styles.contentBlurReveal
                  )}
                  data-blog-content
                  data-inline-link-preview-boundary
                >
                  {children}
                </div>

                {/* End-of-content mark closing the article. It belongs to the text, not to the
                    navigation: the gap above it is half the one below, so it reads as the article
                    signing off rather than as a heading for the rows that follow. Sitting outside
                    the block below also means it still renders when there is no previous or next
                    project to show.

                    Shown at every width, unlike the home page's, where the footer follows a short
                    list closely enough to close it on its own. Here the reader has just come off a
                    long article and the mark is what says it has ended. */}
                <Dinkus className={cn('mt-10 sheet:mt-14', styles.contentBlurRevealItem)} />

                {/* The paper ends here, in the straight edge the reveal footer slides out from
                    under. 112px, twice the gap above the mark at the sheet's size, so it reads as
                    the article signing off rather than as a last line crowding the edge. With no
                    footer the paper runs on to the bottom of the page instead. */}
                <div
                  className={hasProjectNavigation ? 'pb-28' : 'pb-12 sheet:pb-[148px]'}
                  aria-hidden
                />
              </div>
          </div>
        </div>

        {/* Reveal footer: the Previous/Next pair, under the paper, holding still while the paper
            scrolls up off it, so the end of the post reads as the sheet being lifted away rather
            than as one more block arriving. Below 1024px it is a surface of its own under the
            full-bleed paper, with the drafting grid; from there (fromSheet) it is just the text,
            on the desk around the sheet, which RevealDesk holds still. Home keeps its footer on
            the sheet. How it all works without raising the paper is in ui/reveal-footer. */}
        {hasProjectNavigation && (
          <RevealFooter fromSheet className={styles.contentBlurRevealItem}>
            <ProjectNavigationLinks
              previousProject={previousProject}
              nextProject={nextProject}
              onNavigate={handleProjectNavigation}
            />
          </RevealFooter>
        )}

        {/* Decorative entrance overlay: plays the settle-about-the-right-edge-with-a-blur-in visual
            on top of the real paper above, covering it while it travels, then retires itself on the
            landing frame. Has no real children, so it's safe for this to be a transform target —
            nothing here needs to escape a stacking context. As tall as the screen rather than the
            post, since only that much can be seen tilting, and an 8800px sheet would be a needlessly
            huge layer to tilt and blur; with 80px to spare below it, so the lay-down's 12px drift
            never brings its bottom edge into view.
            Server-rendered unconditionally and animated purely by .paperEntranceOverlay, so the
            sheet is already moving on the first painted frame. That stylesheet also owns the two
            cases where the entrance shouldn't play at all (reduced motion, backwards navigation) —
            both are things CSS can answer at paint time and React can't. */}
        <div
          aria-hidden
          className={cn(
            'absolute inset-x-0 top-0 h-[calc(100lvh_+_80px)] sheet:top-[100px] sheet:h-[calc(100lvh_-_20px)] pointer-events-none',
            styles.paperEntranceOverlay
          )}
          style={{ backgroundColor: 'var(--paper-bg)', boxShadow: 'var(--paper-box-shadow)', marginLeft: 'var(--paper-left)', maxWidth: 'var(--paper-max-w)' }}
        />

        {/* Departing sheet (backwards navigation): the page that was open, leaving. The content is
            already revealed underneath (instant-reveal in the mount effect). See
            ui/paper-exit-sheet. */}
        {exitEntrance && !exitDone && <PaperExitSheet onDone={() => setExitDone(true)} />}
      </div>
    </>
  )
}
