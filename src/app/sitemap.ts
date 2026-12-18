import type { MetadataRoute } from 'next'
import { PROJECTS } from '@/lib/projects'
import { SITE_URL } from '@/lib/site-metadata'

// Home and the case studies, read from the same PROJECTS list the home page draws, so a new study
// shows up here without a second edit. No lastModified: a build-time date would change on every
// deploy whether the page did or not, and search engines learn to ignore a lastmod that always moves.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL },
    ...PROJECTS.map(({ slug }) => ({ url: `${SITE_URL}/${slug}` })),
  ]
}
