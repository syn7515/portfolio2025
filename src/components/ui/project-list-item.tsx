"use client";

import type { CSSProperties, MouseEvent } from 'react';
import Link from 'next/link';
import { markPaperHomeForwardNav } from '@/lib/paper-exit-transition';
import ExternalArrow from '@/components/ui/external-arrow';
import { trackCaseStudyOpen, trackOutboundClick } from '@/lib/analytics';

interface ProjectListItemProps {
  title: string;
  // The right-hand column carries whatever context the row needs, not strictly a date: case studies
  // use their year, personal work names its category ("Personal, 2026"). On phones, where the
  // list is centred as a contents page, it is read out but not shown: set as a caption over each
  // title, under it, or once per year, the numbers turned the page into a menu of ten alternating
  // lines, and the titles alone read as the book's contents.
  dates: string;
  href: string;
  // The home page's entrance is CSS-driven so it can run before hydration; these carry that
  // animation's class and its per-item delay rather than a Framer transition.
  className?: string;
  style?: CSSProperties;
}

// The weight is on the class instead (titleClassName), so dark mode can keep its own.
const titleStyle: CSSProperties = {
  fontFamily: 'var(--font-crimson-pro), serif',
  lineHeight: '130%',
  // Tracked in a little tighter than the headings' -0.02em, with the words opened a touch so the
  // tighter letters don't run them together.
  letterSpacing: '-0.025em',
  wordSpacing: '0.02em',
};

// Weight 470 in light mode and 450 in dark: dark stone on white reads thinner than the same stroke
// light on dark, as with the name above the list (page.tsx).
//
// 19px on phones. At 17.5px the titles' x-height (7.4px) all but matched the 14px Inter bio's
// (7.6px) above them, so the two blocks read as one size and only colour told them apart; at 19px
// (8.0px) the list stands a step over the bio and a step under the 32px name. The longest title,
// 309px, still takes one line in a 375px phone's 327px column. From 640px it is 18.5 on the column's
// scale, 19.7px.
const titleClassName = "!font-[470] dark:!font-[450] text-[19px] sm:text-[calc(18.5*var(--text-px))] !text-stone-700 dark:!text-zinc-200 transition-colors duration-150 group-hover:!text-rose-700 group-active:!text-rose-800 group-focus-visible:!text-rose-700 dark:group-hover:!text-rose-400 dark:group-active:!text-rose-500 dark:group-focus-visible:!text-rose-400";
const dividerClassName = "dotted-divider w-full !text-stone-300 dark:!text-zinc-700 transition-[color,opacity] duration-150 group-hover:opacity-40 group-active:opacity-40 group-focus-visible:opacity-40 group-hover:!text-rose-700 group-active:!text-rose-800 group-focus-visible:!text-rose-700 dark:group-hover:!text-rose-400 dark:group-active:!text-rose-500 dark:group-focus-visible:!text-rose-400";
// Shown from 640px only, at the end of the dotted rule.
const datesClassName = "text-[calc(15*var(--text-px))] !font-[460] leading-[160%] font-sans !text-stone-400 dark:!text-zinc-500 whitespace-nowrap transition-[color,opacity] duration-150 group-hover:opacity-100 group-active:opacity-100 group-focus-visible:opacity-100 group-hover:!text-rose-700 group-active:!text-rose-800 group-focus-visible:!text-rose-700 dark:group-hover:!text-rose-400 dark:group-active:!text-rose-500 dark:group-focus-visible:!text-rose-400";
// Only the row-specific part: the hover nudge. Size, colour and the rose hover come from the mark
// itself now. Tailwind v4 animates `translate` as its own property, not through `transform` —
// matching the inline `transition: scale ...` the social links use.
const externalIconClassName = "transition-[color,translate] motion-safe:group-hover:translate-x-px motion-safe:group-hover:-translate-y-px";

// 6px above and below a row, a single line of title at every width: with the list's 2px gap, titles
// 14px apart, about twice their size apart. It was 8px from 640px, where the 19.7px titles sat 18px
// apart, 2.2 times their size, and read as a looser list than the same rows on a phone.
const linkClassName = "group block w-full cursor-pointer rounded py-1.5";

// Pressing a row presses its words. On phones that is the centred title, pulling in about its
// middle. From 640px it is the title alone, anchored at its left edge as the rail's labels are, so
// the dotted divider and the dates hold still rather than the full-width row pulling in about its
// middle.
const PRESS_SCALE = 'cubic-bezier(0.23, 1, 0.32, 1)';
const pressClassName = "origin-left motion-safe:group-active:scale-[0.98]";
const pressMobileClassName = "origin-center motion-safe:group-active:scale-[0.98]";
const pressTransition = `scale 150ms ${PRESS_SCALE}`;
const linkStyle: CSSProperties = { textDecoration: 'none' };

export default function ProjectListItem({
  title,
  dates,
  href,
  className,
  style,
}: ProjectListItemProps) {
  // Off-site rows (personal projects) skip the paper transition entirely. markPaperHomeForwardNav
  // hands the *destination* a pre-paint origin signal that the destination is then responsible for
  // clearing — a destination on another origin never will, leaving the flag in sessionStorage for
  // layout.tsx to promote back onto <html> on the next full load of this site.
  const isExternal = /^https?:\/\//i.test(href);

  const handleNavigation = (event: MouseEvent<HTMLAnchorElement>) => {
    // Recorded before the guard below, not after it: a cmd-click opens the study in a new tab, so
    // it is every bit as much an open as a plain one, and only the paper transition cares about
    // the difference. href is a bare in-site path for this branch, which is the slug the dashboard
    // groups by.
    trackCaseStudyOpen(href.replace(/^\//, ''));

    // Modified clicks open another browsing context; don't leave the current Home document carrying
    // an origin signal for a navigation that did not occur there.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    markPaperHomeForwardNav();
  };

  // The off-site rows are personal projects rather than case studies, so they report as outbound
  // alongside the footer's socials. Modified clicks are still real visits here — the destination
  // opens in another tab either way — so unlike the branch above they are not filtered out.
  const handleExternalNavigation = () => {
    trackOutboundClick(href, title);
  };

  const lastSpace = title.lastIndexOf(' ');
  const titleHead = title.slice(0, lastSpace + 1);
  const titleTail = title.slice(lastSpace + 1);

  const icon = isExternal ? <ExternalArrow className={externalIconClassName} /> : null;

  const content = (
    <>
      {/* Mobile: below 640px the paper is the whole screen, a page, and the list is set as a book's
          contents page is, the titles alone on the page's middle. Each takes one line on a 375px
          phone; on a narrower one that wraps, balance evens the two lines out. The title's last
          word and the arrow stay one nowrap run, so a wrap never strands the arrow on a line of its
          own. The dates go to screen readers only (see `dates`). */}
      <div className={`sm:hidden not-italic text-center ${pressMobileClassName}`} style={{ transition: pressTransition }}>
        <span className="block [text-wrap:balance]">
          <span className={titleClassName} style={titleStyle}>{titleHead}</span>
          <span className={`${titleClassName} !text-nowrap`} style={titleStyle}>{titleTail}{icon}</span>
        </span>
        <span className="sr-only">, {dates}</span>
      </div>

      {/* Desktop: title, dotted divider, and dates on a single row */}
      <div className="hidden sm:flex items-center gap-3 not-italic">
        <span
          className={`${titleClassName} ${pressClassName}`}
          // The class's color transition, restated here alongside the press scale.
          style={{ ...titleStyle, whiteSpace: 'nowrap', transition: `color 150ms cubic-bezier(0.4, 0, 0.2, 1), ${pressTransition}` }}
        >
          {title}{icon}
        </span>
        <div className="flex-1">
          <div className={dividerClassName} />
        </div>
        <span className={datesClassName}>{dates}</span>
      </div>

      {/* Only one of the two blocks above is ever displayed, so this announces once. */}
      {isExternal && <span className="sr-only"> (opens in a new tab)</span>}
    </>
  );

  return (
    <div
      className={`w-full${className ? ` ${className}` : ''}`}
      style={style}
    >
      {isExternal ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleExternalNavigation}
          className={linkClassName}
          style={linkStyle}
        >
          {content}
        </a>
      ) : (
        <Link
          href={href}
          onClick={handleNavigation}
          className={linkClassName}
          style={linkStyle}
        >
          {content}
        </Link>
      )}
    </div>
  );
}
