"use client"

import BlogPostLayout from '@/components/blog-post-layout'
import MDXContent from './content.mdx'

export default function AthenahealthPost() {
  return (
    <BlogPostLayout slug="athenahealth" title={"Encouraging prompt\nmedical bill payment"} subtitle="AthenaHealth · 2023">
      <MDXContent />
    </BlogPostLayout>
  )
}


