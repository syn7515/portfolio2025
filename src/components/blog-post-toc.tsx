"use client"

import React from 'react'
import { cn } from '@/lib/utils'
import { useToc } from '@/components/use-toc'

interface BlogPostTocProps {
  contentSelector?: string
  className?: string
}

/**
 * The sidebar's text table of contents, shown at 1200–1362.5px and from 1520px, where the sheet's
 * left margin has room for full labels. Elsewhere the same entries are rendered as tick marks by
 * blog-post-rail-nav.
 */
export default function BlogPostToc({ contentSelector, className }: BlogPostTocProps) {
  const { items, activeId, goTo } = useToc(contentSelector)

  if (items.length === 0) return null

  return (
    // Flush right against the sheet from 1520px: see the sidebar in blog-post-layout.tsx.
    <nav aria-label="Table of contents" className={cn('flex flex-col min-[1520px]:items-end gap-1', className)}>
      {items.map(({ id, text }) => (
        <button
          key={id}
          type="button"
          onClick={() => goTo(id)}
          className={cn(
            // Weight 470 in light mode and 450 in dark, as Home's project titles (ui/project-list-item).
            'font-[470] dark:font-[450] origin-left min-[1520px]:origin-right cursor-pointer rounded text-left min-[1520px]:text-right hover:translate-x-[12px] hover:text-rose-700 active:text-rose-800 dark:hover:text-rose-400 dark:active:text-rose-500 motion-safe:active:scale-[0.97]',
            activeId === id
              ? 'text-stone-800 dark:text-zinc-100'
              : 'text-stone-400 dark:text-zinc-400'
          )}
          style={{
            fontFamily: 'var(--font-crimson-pro), serif',
            fontSize: '18px',
            letterSpacing: '-0.02em',
            textShadow: 'var(--toc-text-shadow)',
            transition: 'color 200ms ease-out, translate 200ms ease-out, scale 150ms cubic-bezier(0.23, 1, 0.32, 1)',
          }}
        >
          {text}
        </button>
      ))}
    </nav>
  )
}
