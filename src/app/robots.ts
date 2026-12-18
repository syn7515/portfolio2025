import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site-metadata'

// Production only in effect: Vercel already sends `X-Robots-Tag: noindex` on preview deployments,
// so nothing here has to tell the two apart. /api/ holds nothing a page needs to render (the case
// studies import their MDX at build time), so a crawler can skip it.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
