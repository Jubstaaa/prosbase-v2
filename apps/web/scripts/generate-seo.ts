import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { db, leagues, players, teams } from '../../../packages/db/src/index.ts'
import { desc, isNotNull } from 'drizzle-orm'

const SITE_URL = (process.env.SITE_URL ?? 'https://prosbase.com').replace(/\/+$/, '')
const PUBLIC_DIR = resolve(import.meta.dir, '..', 'public')
const SITEMAP_PATH = resolve(PUBLIC_DIR, 'sitemap.xml')
const ROBOTS_PATH = resolve(PUBLIC_DIR, 'robots.txt')
const DDRAGON_VERSIONS_URL = 'https://ddragon.leagueoflegends.com/api/versions.json'

function xmlEscape(value: string) {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;')
}

function createUrlEntry(path: string, lastmod: string, changefreq: string, priority: string) {
    return `  <url>
    <loc>${xmlEscape(`${SITE_URL}${path}`)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`
}

async function fetchChampionUrls(lastmod: string) {
    const versionsRes = await fetch(DDRAGON_VERSIONS_URL)
    const versions = await versionsRes.json() as string[]
    const version = versions[0]

    if (!version) return []

    const champsRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`)
    const champsJson = await champsRes.json() as { data?: Record<string, { id: string }> }
    const championIds = Object.values(champsJson.data ?? {}).map(champion => champion.id)

    return championIds.map((id) =>
        createUrlEntry(`/champions/${id}`, lastmod, 'daily', '0.7'))
}

async function buildSitemapXml() {
    const fallbackDate = new Date().toISOString()
    const staticRoutes = [
        createUrlEntry('/', fallbackDate, 'daily', '1.0'),
        createUrlEntry('/probuilds', fallbackDate, 'hourly', '0.9'),
        createUrlEntry('/pros', fallbackDate, 'daily', '0.9'),
        createUrlEntry('/teams', fallbackDate, 'daily', '0.8'),
        createUrlEntry('/champions', fallbackDate, 'daily', '0.8'),
        createUrlEntry('/leagues', fallbackDate, 'daily', '0.8'),
        createUrlEntry('/streams', fallbackDate, 'hourly', '0.8'),
        createUrlEntry('/live', fallbackDate, 'hourly', '0.8'),
        createUrlEntry('/ghosts', fallbackDate, 'hourly', '0.7'),
        createUrlEntry('/create-profile', fallbackDate, 'weekly', '0.4'),
        createUrlEntry('/search', fallbackDate, 'daily', '0.4'),
    ]
    const championUrls = await fetchChampionUrls(fallbackDate).catch((error) => {
        console.warn('Champion sitemap generation failed, skipping champion detail routes.')
        console.warn(error instanceof Error ? error.message : String(error))
        return []
    })

    try {
        const [playerRows, teamRows, leagueRows] = await Promise.all([
            db.select({ slug: players.slug, updatedAt: players.updatedAt, createdAt: players.createdAt })
                .from(players)
                .where(isNotNull(players.slug))
                .orderBy(desc(players.updatedAt), desc(players.createdAt)),
            db.select({ slug: teams.slug, updatedAt: teams.updatedAt, createdAt: teams.createdAt })
                .from(teams)
                .where(isNotNull(teams.slug))
                .orderBy(desc(teams.updatedAt), desc(teams.createdAt)),
            db.select({ slug: leagues.slug, updatedAt: leagues.updatedAt, createdAt: leagues.createdAt })
                .from(leagues)
                .where(isNotNull(leagues.slug))
                .orderBy(desc(leagues.updatedAt), desc(leagues.createdAt)),
        ])

        const playerUrls = playerRows.map(({ slug, updatedAt, createdAt }) =>
            createUrlEntry(`/player/${slug}`, (updatedAt ?? createdAt ?? new Date()).toISOString(), 'daily', '0.7'))
        const teamUrls = teamRows.map(({ slug, updatedAt, createdAt }) =>
            createUrlEntry(`/teams/${slug}`, (updatedAt ?? createdAt ?? new Date()).toISOString(), 'daily', '0.7'))
        const leagueUrls = leagueRows.map(({ slug, updatedAt, createdAt }) =>
            createUrlEntry(`/leagues/${slug}`, (updatedAt ?? createdAt ?? new Date()).toISOString(), 'daily', '0.6'))

        return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...staticRoutes, ...championUrls, ...playerUrls, ...teamUrls, ...leagueUrls].join('\n')}
</urlset>
`
    } catch (error) {
        console.warn('DB unavailable during sitemap generation, falling back to static and champion routes only.')
        console.warn(error instanceof Error ? error.message : String(error))
    }

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...staticRoutes, ...championUrls].join('\n')}
</urlset>
`
}

function buildRobotsTxt() {
    return [
        'User-agent: *',
        'Allow: /',
        'Disallow: /dashboard',
        'Disallow: /dashboard/',
        '',
        `Sitemap: ${SITE_URL}/sitemap.xml`,
        '',
    ].join('\n')
}

async function main() {
    mkdirSync(PUBLIC_DIR, { recursive: true })

    const [sitemapXml, robotsTxt] = await Promise.all([
        buildSitemapXml(),
        Promise.resolve(buildRobotsTxt()),
    ])

    writeFileSync(SITEMAP_PATH, sitemapXml)
    writeFileSync(ROBOTS_PATH, robotsTxt)

    console.log(`Generated ${SITEMAP_PATH}`)
    console.log(`Generated ${ROBOTS_PATH}`)
}

main().catch((error) => {
    console.error(error)
    process.exit(1)
})
