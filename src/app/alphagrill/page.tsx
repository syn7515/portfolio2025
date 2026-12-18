"use client"

import BlogPostLayout from '@/components/blog-post-layout'
import MDXContent from './content.mdx'

export default function AlphaGrillPost() {
  return (
    <BlogPostLayout
      slug="alphagrill"
      title={"Robot interface for\ncollaboration in kitchen"}
      subtitle="Aniai · 2026 – Ongoing"
    >
      <MDXContent />
    </BlogPostLayout>
  )
}
