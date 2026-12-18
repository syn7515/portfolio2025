"use client"

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { cn, prefersReducedMotion } from '@/lib/utils'
import { PROJECTS } from '@/lib/projects'
import { markPaperBackNav } from '@/lib/paper-exit-transition'

// The bars are in the page's ink (the menu's current post, stone-700 / zinc-200), not the quieter stone-500 the links rest
// in: on a phone the bar is tucked away while the reader reads, so when it's back it should be found at a glance
// (2026-12-19 "메뉴 아이콘 이제 항상 보이는 거 아니니까 색깔 좀 더 눈에 띄게"). They take the site's rose on hover and a
// step deeper while pressed, as the links do.
const BAR_CLASS = 'absolute left-[8px] right-[8px] h-[1.5px] rounded-none bg-stone-700 dark:bg-zinc-200 group-hover:bg-rose-700 group-active:bg-rose-800 dark:group-hover:bg-rose-400 dark:group-active:bg-rose-500 transition-[background-color] duration-150 motion-safe:transition-[translate,rotate,opacity,filter,background-color] motion-safe:duration-250 motion-safe:ease-out'

// How long the overlay takes to settle into a solid paper sheet before the route swap happens
const LEAVE_FADE_MS = 300
const OVERLAY_REVEAL_MS = 250

// Items rise and sharpen in on open with the same curve, distance and 40ms step as home's project
// rows (home-content-rise in app/page.module.css). Closing drops the stagger and the delay so the
// whole list leaves with the overlay instead of lingering row by row.
const ITEM_RISE_EASE = 'cubic-bezier(0.23, 1, 0.32, 1)'
const ITEM_RISE_MS = 500
const ITEM_BASE_DELAY_MS = 60
const ITEM_STAGGER_MS = 40

// The press scale shared by the logo, the menu toggle and the menu's post links. It rides the
// standalone `scale` property, so on the links it composes with the rise's inline `transform`.
const PRESS_SCALE_TRANSITION = 'scale 150ms cubic-bezier(0.23, 1, 0.32, 1)'

// On a phone the bar steps out of the way while the reader reads, as a phone browser's own toolbar
// does: scrolling down past it tucks it up off the screen, and it comes back on a scroll up, at the
// top of the page, or when it takes keyboard focus. Each needs a little travel in one direction, so
// a finger's jitter or momentum's last pixels don't flick it in and out.
const TUCK_MEDIA = '(max-width: 639.98px)'
const TUCK_AFTER_PX = 6
const SHOW_AFTER_PX = 10

const riseTransition = (delayMs: number) =>
  ['opacity', 'transform', 'filter']
    .map(prop => `${prop} ${ITEM_RISE_MS}ms ${ITEM_RISE_EASE} ${delayMs}ms`)
    .concat('color 300ms ease-out', PRESS_SCALE_TRANSITION)
    .join(', ')

export default function BlogPostMobileMenu() {
  const router = useRouter()
  const pathname = usePathname()
  const slug = pathname.split('/').filter(Boolean)[0]
  const isProjectRoute = PROJECTS.some(project => project.slug === slug)
  const [open, setOpen] = useState(false)
  const menuOpen = open && isProjectRoute
  // Navigation-in-progress: the overlay stays up and fades to opaque paper so the old page is
  // swapped out behind it instead of visibly vanishing, then the new page's own entrance fade
  // picks up from the same paper color.
  const [leaving, setLeaving] = useState(false)
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const departurePathRef = useRef<string | null>(null)

  useEffect(() => () => {
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current)
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current)
  }, [])

  // Keep the solid overlay in place until Next has committed the destination route. Only then
  // reveal the new page beneath it; the top navbar lives outside this layer and never unmounts.
  useEffect(() => {
    if (!leaving || !departurePathRef.current || pathname === departurePathRef.current) return

    const frame = requestAnimationFrame(() => {
      setOpen(false)
      revealTimerRef.current = setTimeout(() => {
        setLeaving(false)
        departurePathRef.current = null
      }, OVERLAY_REVEAL_MS)
    })

    return () => cancelAnimationFrame(frame)
  }, [leaving, pathname])

  const handleLinkClick = (e: React.MouseEvent, href: string, isCurrent: boolean) => {
    if (leaving) {
      e.preventDefault()
      return
    }
    if (isCurrent) {
      e.preventDefault()
      setOpen(false)
      return
    }
    // The logo navigates home immediately with no exit fade, matching the sidebar's back-to-home
    // link in blog-post-layout — including flagging the departure as backwards, so home lands with
    // its content already settled and a sheet sliding off it.
    if (href === '/') {
      setOpen(false)
      markPaperBackNav()
      return
    }
    e.preventDefault()
    // Reduced motion: skip the fade-to-paper entirely and navigate at once.
    if (prefersReducedMotion()) {
      setOpen(false)
      router.push(href)
      return
    }
    departurePathRef.current = pathname
    setLeaving(true)
    leaveTimerRef.current = setTimeout(() => router.push(href), LEAVE_FADE_MS)
  }

  // Tucked while reading on a phone (TUCK_MEDIA). The scroll is clamped to the page's range, so
  // iOS's rubber band past either end doesn't read as a change of direction. Within the bar's own
  // height of the top it always shows, as there is nothing under it to read yet.
  const [tucked, setTucked] = useState(false)
  const tuckedRef = useRef(false)
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const phone = window.matchMedia(TUCK_MEDIA)
    const tuck = (next: boolean) => {
      if (tuckedRef.current === next) return
      tuckedRef.current = next
      setTucked(next)
    }
    let lastY = window.scrollY
    // Distance scrolled in the current direction: positive down, negative up.
    let travel = 0
    const onScroll = () => {
      const maxY = Math.max(document.documentElement.scrollHeight - window.innerHeight, 0)
      const y = Math.min(Math.max(window.scrollY, 0), maxY)
      const dy = y - lastY
      lastY = y
      const barHeight = navRef.current?.offsetHeight ?? 48
      if (!phone.matches || !isProjectRoute || y <= barHeight) {
        travel = 0
        tuck(false)
        return
      }
      if (dy === 0) return
      travel = Math.sign(dy) === Math.sign(travel) ? travel + dy : dy
      if (travel > TUCK_AFTER_PX) tuck(true)
      else if (travel < -SHOW_AFTER_PX) tuck(false)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    phone.addEventListener('change', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      phone.removeEventListener('change', onScroll)
      // A new page opens at its top, with the bar out.
      tuckedRef.current = false
      setTucked(false)
    }
  }, [isProjectRoute, pathname])

  // The menu brings the bar back with it, its toggle being the way out. The top-edge fade under
  // the bar (blog-post-layout.tsx) stays put: text still runs out softly under the top of the
  // screen with the bar gone.
  const barTucked = tucked && !menuOpen && !leaving

  // Lock body scroll while the overlay is open
  useEffect(() => {
    if (!menuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [menuOpen])

  // Close on Escape
  useEffect(() => {
    if (!menuOpen || leaving) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen, leaving])

  // Each project by what it is, not by the company or product name, which a reader hasn't heard of: the line the home page
  // list and the case studies' footer navigation give it, with its year as a small caption over it.
  const items = PROJECTS.map(p => ({
    href: `/${p.slug}`,
    label: p.description,
    year: p.year,
    slug: p.slug as string | undefined,
  }))

  // Up to the sheet breakpoint, wherever the paper runs full-bleed and has no edge of its own: the
  // bar is the page's top edge there. From 820px it sits over the compact rail, which gives up its
  // Home button to the logo below the sheet (blog-post-rail-nav.tsx).
  return (
    <div className="sheet:hidden">
      {/* Blurred full-viewport overlay. The links form one full-width band across its middle; a tap
          on the scrim above or below that band closes the menu. */}
      <div
        id="mobile-menu"
        aria-hidden={!menuOpen}
        onClick={(e) => {
          if (e.target === e.currentTarget && !leaving) setOpen(false)
        }}
        className={cn(
          'fixed inset-0 z-[65] flex items-center justify-center transition-[opacity,visibility,background-color] duration-250 ease-out motion-reduce:transition-none',
          menuOpen ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'
        )}
        style={{
          backgroundColor: leaving
            ? 'var(--paper-bg)'
            : 'color-mix(in srgb, var(--paper-bg) 80%, transparent)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
        }}
      >
        <nav
          aria-label="Mobile"
          className={cn(
            'flex w-full flex-col text-center transition-[opacity,filter] duration-250 ease-out',
            leaving && 'opacity-0 blur-[3px] pointer-events-none'
          )}
        >
          {items.map((item, index) => {
            const isCurrent = item.slug !== undefined && item.slug === slug
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleLinkClick(e, item.href, isCurrent)}
                aria-current={isCurrent ? 'page' : undefined}
                data-mobile-menu-current={isCurrent ? '' : undefined}
                // Each row spans the viewport and carries half the old 20px gap on top of its own
                // 4px padding, so the rows meet with no dead strip between them while each label
                // sits exactly where it did. The grey tap flash is off because across a full-width
                // row it reads as a slab; the label's colour change is the press feedback.
                className={cn(
                  'block w-full px-8 py-[14px] text-[20px] leading-[1.3] font-[460] tracking-[-0.01em] !not-italic motion-safe:active:scale-[0.97] motion-reduce:!transform-none motion-reduce:!filter-none [-webkit-tap-highlight-color:transparent]',
                  isCurrent
                    ? '!text-stone-700 dark:!text-zinc-200'
                    : '!text-stone-500 dark:!text-zinc-400 !no-underline hover:!text-rose-700 active:!text-rose-800 dark:hover:!text-rose-400 dark:active:!text-rose-500'
                )}
                tabIndex={menuOpen ? undefined : -1}
                style={{
                  opacity: menuOpen ? 1 : 0,
                  transform: menuOpen ? 'translateY(0)' : 'translateY(20px)',
                  filter: menuOpen ? 'blur(0)' : 'blur(1.5px)',
                  // Delay is held in the shorthand, not transitionDelay: React warns on mixing the two.
                  transition: menuOpen
                    ? riseTransition(ITEM_BASE_DELAY_MS + index * ITEM_STAGGER_MS)
                    : `color 300ms ease-out, opacity 200ms ease-out, filter 200ms ease-out, transform 0ms linear 250ms, ${PRESS_SCALE_TRANSITION}`,
                }}
              >
                {/* inline-block: the current page's underline is the title's, not carried onto its year */}
                <span className="inline-block mb-1 text-[13px] leading-[18px] font-[400] tracking-normal tabular-nums !text-stone-400 dark:!text-zinc-500">
                  {item.year}
                </span>
                {/* Two lines at every width the menu is shown at (up to the sheet breakpoint), not one on a wider
                    phone or tablet: the titles run 354-385px on one line, so a 16em (320px) measure breaks each,
                    and balance evens the two lines out */}
                <span className="mx-auto block max-w-[16em] text-balance">{item.label}</span>
              </Link>
            )
          })}
        </nav>
      </div>

      {/* Persistent mobile top navigation: home logo on the left, menu toggle on the right. The bar
          has no side padding of its own: each control fills the bar's full height and runs out to
          its own edge of the viewport, carrying the old 24px inset as padding so the icons sit
          where they did while the tap target grows into the corner.
          Its height rides the viewport width, on the same ramp as the paper's padding over the
          title (blog-post-layout.tsx), which stays twice it: 48px on a phone, held from 384px down,
          to 64px at the sheet (16px over 640px = 2.5vw; intercept 48px - 9.6px = 2.4rem). The
          icons keep their size and inset, so the logo stays in line with the rail below it from
          820px; only the air around them grows. The TOC's jumps read its bottom edge (use-toc).
          On a phone it tucks up out of the way while the reader scrolls down (`tucked` above);
          focus brings it back, so a keyboard reader tabbing to it finds it on screen. */}
      <nav
        ref={navRef}
        aria-label="Primary"
        aria-hidden={!isProjectRoute}
        data-top-navbar
        onFocus={() => {
          tuckedRef.current = false
          setTucked(false)
        }}
        className={cn(
          'fixed inset-x-0 top-0 z-[70] flex h-[clamp(3rem,calc(2.5vw_+_2.4rem),4rem)] transform-gpu items-stretch justify-between pointer-events-none motion-safe:transition-transform motion-safe:duration-[400ms] motion-safe:ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
          isProjectRoute && !barTucked ? 'translate-y-0' : '-translate-y-full'
        )}
      >
        {/* The link pads the mark 24px on both sides, so the target runs from the viewport edge to
            as far past the mark on its right. The press scale sits on the mark's own box, not the
            link, so the mark shrinks about its own centre. */}
        <Link
          href="/"
          aria-label="Sue Park — Home"
          tabIndex={!isProjectRoute || leaving ? -1 : undefined}
          onClick={(e) => handleLinkClick(e, '/', false)}
          className={cn(
            'group inline-flex items-center px-6 rounded !no-underline [-webkit-tap-highlight-color:transparent]',
            isProjectRoute && !leaving ? 'pointer-events-auto' : 'pointer-events-none'
          )}
        >
          {/* The same portrait the tab icon uses, so the mark is one asset in both places. Its
              squircle is baked into the PNG as transparent corners — a border-radius here would
              only round an already-rounded shape and clip the edge twice. The link carries the
              name, so the image itself is decorative. The old `translate-y-[3px]` went with it: it
              was nudging a script baseline that no longer exists, and the image centres on its
              own. */}
          <span
            className="relative block size-7 motion-safe:group-active:scale-[0.97]"
            style={{ transition: PRESS_SCALE_TRANSITION }}
          >
            <img
              src="/favicon.svg"
              alt=""
              aria-hidden
              width={28}
              height={28}
              draggable={false}
              className="block size-7 select-none"
            />
            {/* Pressed, a dark scrim comes over the portrait, as a photo dims under a finger. It is
                masked by the portrait itself, so it keeps to the squircle baked into the image
                rather than darkening its transparent corners. */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-black/25 opacity-0 transition-opacity duration-150 ease-out group-active:opacity-100"
              style={{
                WebkitMaskImage: 'url(/favicon.svg)',
                maskImage: 'url(/favicon.svg)',
                WebkitMaskSize: '100% 100%',
                maskSize: '100% 100%',
              }}
            />
          </span>
        </Link>

        {/* The bars keep their old 36px box, now nested so the button itself can fill the bar's
            height and reach the viewport edge; pr-4 is the old 24px inset less the -8px pull, and
            pl-4 matches it, so as with the logo the target runs 24px past the bars on both sides.
            Like the logo, the press scale goes on that inner box so it shrinks about the icon's
            centre. */}
        <button
          type="button"
          onClick={() => { if (!leaving) setOpen(v => !v) }}
          disabled={!isProjectRoute || leaving}
          aria-label={menuOpen && !leaving ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen && !leaving}
          aria-controls="mobile-menu"
          className="group pointer-events-auto inline-flex items-center px-4 cursor-pointer disabled:pointer-events-none [-webkit-tap-highlight-color:transparent]"
        >
          <span
            aria-hidden
            className="relative block size-9 motion-safe:group-active:scale-[0.97]"
            style={{ transition: PRESS_SCALE_TRANSITION }}
          >
            {/* Top bar: rotates while sliding down to the center, forming the "\" diagonal (pointing top-left) */}
            <span
              className={cn(BAR_CLASS, 'top-[10px]', menuOpen && !leaving && 'translate-y-[7px] rotate-45')}
            />
            {/* Middle bar: dissolves with a blur */}
            <span
              className={cn(BAR_CLASS, 'top-[17px]', menuOpen && !leaving && 'opacity-0 blur-[3px]')}
            />
            {/* Bottom bar: rotates while sliding up to the center, forming the "/" diagonal */}
            <span
              className={cn(BAR_CLASS, 'top-[24px]', menuOpen && !leaving && '-translate-y-[7px] -rotate-45')}
            />
          </span>
        </button>
      </nav>
    </div>
  )
}
