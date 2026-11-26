import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { normalizeSiteUrl } from '@prosbase/shared'

// The sitemaps themselves are built by the API from the database and served under /sitemap.xml.
const SITE_URL = normalizeSiteUrl(process.env.SITE_URL)
const ROBOTS_PATH = resolve(import.meta.dir, '..', 'public', 'robots.txt')

const robots = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /dashboard',
    'Disallow: /dashboard/',
    'Disallow: /stream-overlay',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
].join('\n')

writeFileSync(ROBOTS_PATH, robots)
console.log(`Generated ${ROBOTS_PATH}`)
