"use client"

import BlogPostLayout from '@/components/blog-post-layout'
import MDXContent from './content.mdx'

export default function AniaiHomePost() {
  return (
    <BlogPostLayout slug="aniai-home" title={"Introducing Kitchen\nRobots to the World"} subtitle="Aniai · 2026">
      <MDXContent />
    </BlogPostLayout>
  )
}
