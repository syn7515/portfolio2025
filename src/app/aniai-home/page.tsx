"use client"

import BlogPostLayout from '@/components/blog-post-layout'
import MDXContent from './content.mdx'

export default function AniaiHomePost() {
  return (
    <BlogPostLayout slug="aniai-home" title={"Introducing kitchen\nrobots to the world"} subtitle="Aniai · 2026">
      <MDXContent />
    </BlogPostLayout>
  )
}
