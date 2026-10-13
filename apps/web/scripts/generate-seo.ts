import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import postgres from 'postgres'

const SITE_URL = (process.env.SITE_URL || 'https://prosbase.com').replace(/\/+$/, '')
const PUBLIC_DIR = resolve(import.meta.dir, '..', 'public')
const SITEMAP_INDEX_PATH = resolve(PUBLIC_DIR, 'sitemap.xml')
const SITEMAPS_DIR = resolve(PUBLIC_DIR, 'sitemaps')
const ROBOTS_PATH = resolve(PUBLIC_DIR, 'robots.txt')
const DDRAGON_VERSIONS_URL = 'https://ddragon.leagueoflegends.com/api/versions.json'
const DATABASE_URL = process.env.DATABASE_URL
const SITEMAP_CHUNK_SIZE = 10000

// Kept literal rather than imported: this script runs standalone at build time, before the
// workspace packages are resolvable.
const REGION_CODES = [
    'euw', 'kr', 'na', 'eune', 'br', 'lan', 'las', 'oce', 'tr', 'ru', 'jp', 'ph', 'sg', 'th', 'tw', 'vn', 'me',
]
const ROLES = ['top', 'jungle', 'mid', 'bot', 'support']

type SlugRow = {
    slug: string
    updated_at: string | Date | null
    created_at: string | Date | null
}

type SitemapFile = {
    path: string
    entries: string[]
    lastmod: string
}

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

function createSitemapXml(entries: string[]) {
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`
}

function createSitemapIndexXml(files: SitemapFile[]) {
    const entries = files.map((file) => `  <sitemap>
    <loc>${xmlEscape(`${SITE_URL}/${file.path}`)}</loc>
    <lastmod>${file.lastmod}</lastmod>
  </sitemap>`)

    return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</sitemapindex>
`
}

function chunkEntries(entries: string[], chunkSize: number) {
    const chunks: string[][] = []
    for (let index = 0; index < entries.length; index += chunkSize) {
        chunks.push(entries.slice(index, index + chunkSize))
    }
    return chunks
}

async function fetchChampionUrls(lastmod: string) {
    const versionsRes = await fetch(DDRAGON_VERSIONS_URL)
    const versions = await versionsRes.json() as string[]
    const version = versions[0]

    if (!version) return []

    const champsRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`)
    const champsJson = await champsRes.json() as { data?: Record<string, { id: string }> }
    // ddragon cosmetic variants (Jade_Ahri, ...) reuse the base champion's name and
    // would be indexed as duplicates of the real champion page. Real ids have no underscore.
    const championIds = Object.values(champsJson.data ?? {})
        .map(champion => champion.id)
        .filter(id => !id.includes('_'))

    return championIds.map((id) =>
        createUrlEntry(`/champions/${id}`, lastmod, 'daily', '0.7'))
}

function createChunkedSitemaps(baseName: string, entries: string[], lastmod: string, chunkSize = SITEMAP_CHUNK_SIZE) {
    return chunkEntries(entries, chunkSize).map((chunk, index) => ({
        path: `sitemaps/${baseName}-${index}.xml`,
        entries: chunk,
        lastmod,
    }))
}

async function buildSitemaps() {
    const fallbackDate = new Date().toISOString()
    const staticRoutes = [
        createUrlEntry('/', fallbackDate, 'daily', '1.0'),
        createUrlEntry('/leaderboards', fallbackDate, 'hourly', '0.9'),
        createUrlEntry('/probuilds', fallbackDate, 'hourly', '0.9'),
        createUrlEntry('/pentakills', fallbackDate, 'daily', '0.7'),
        createUrlEntry('/pros', fallbackDate, 'daily', '0.9'),
        createUrlEntry('/teams', fallbackDate, 'daily', '0.8'),
        createUrlEntry('/champions', fallbackDate, 'daily', '0.8'),
        createUrlEntry('/leagues', fallbackDate, 'daily', '0.8'),
        createUrlEntry('/streams', fallbackDate, 'hourly', '0.8'),
        createUrlEntry('/live', fallbackDate, 'hourly', '0.8'),
        createUrlEntry('/esports', fallbackDate, 'hourly', '0.8'),
        createUrlEntry('/ghosts', fallbackDate, 'hourly', '0.7'),
        createUrlEntry('/about', fallbackDate, 'monthly', '0.5'),
        createUrlEntry('/privacy-policy', fallbackDate, 'yearly', '0.2'),
        createUrlEntry('/terms-of-service', fallbackDate, 'yearly', '0.2'),
        createUrlEntry('/cookies', fallbackDate, 'yearly', '0.2'),
        // Editorial landing pages: one per region and per role, each with its own
        // server-rendered heading and intro from the API's meta templates.
        ...REGION_CODES.map((code) => createUrlEntry(`/leaderboards/${code}`, fallbackDate, 'hourly', '0.7')),
        ...ROLES.map((role) => createUrlEntry(`/pros/${role}`, fallbackDate, 'daily', '0.7')),
    ]
    const championUrls = await fetchChampionUrls(fallbackDate).catch((error) => {
        console.warn('Champion sitemap generation failed, skipping champion detail routes.')
        console.warn(error instanceof Error ? error.message : String(error))
        return []
    })

    const sitemapFiles: SitemapFile[] = [
        { path: 'sitemaps/static.xml', entries: staticRoutes, lastmod: fallbackDate },
    ]

    if (championUrls.length > 0) {
        sitemapFiles.push({ path: 'sitemaps/champions.xml', entries: championUrls, lastmod: fallbackDate })
    }

    try {
        if (!DATABASE_URL) throw new Error('DATABASE_URL is not set')

        const sql = postgres(DATABASE_URL)
        const playerRows = await sql<(SlugRow & { id: number })[]>`select id, slug, updated_at, created_at from players where slug is not null order by updated_at desc, created_at desc`
        const summonerIds = await sql<{ player_id: number }[]>`select distinct player_id from summoners where player_id is not null`
        const pentakillIds = await sql<{ player_id: number }[]>`select distinct player_id from player_pentakill_videos`
        const statsIds = await sql<{ player_id: number }[]>`select distinct player_id from scoreboard_players`
        const hasSummoners = new Set(summonerIds.map((r) => r.player_id))
        const hasPentakills = new Set(pentakillIds.map((r) => r.player_id))
        const hasStats = new Set(statsIds.map((r) => r.player_id))
        const teamRows = await sql<SlugRow[]>`select slug, updated_at, created_at from teams where slug is not null order by updated_at desc, created_at desc`
        const leagueRows = await sql<SlugRow[]>`select slug, updated_at, created_at from leagues where slug is not null order by updated_at desc, created_at desc`
        const patchRows = await sql<{ patch: string; last_seen: Date | null }[]>`select patch, max(game_start_time) as last_seen from summoners_match_info where patch is not null group by patch order by max(game_start_time) desc`
        await sql.end()

        const toIso = (value: string | Date | null) => value ? new Date(value).toISOString() : fallbackDate
        const playerUrls = playerRows.flatMap(({ id, slug, updated_at, created_at }) => {
            const lastmod = toIso(updated_at ?? created_at)
            const urls = [createUrlEntry(`/player/${slug}`, lastmod, 'daily', '0.7')]
            if (hasStats.has(id)) {
                urls.push(createUrlEntry(`/player/${slug}/stats`, lastmod, 'daily', '0.6'))
            }
            if (hasSummoners.has(id)) {
                urls.push(createUrlEntry(`/player/${slug}/probuilds`, lastmod, 'daily', '0.6'))
                urls.push(createUrlEntry(`/player/${slug}/records`, lastmod, 'weekly', '0.5'))
            }
            if (hasSummoners.has(id) && hasPentakills.has(id)) {
                urls.push(createUrlEntry(`/player/${slug}/pentakills`, lastmod, 'weekly', '0.5'))
            }
            return urls
        })
        const teamUrls = teamRows.map(({ slug, updated_at, created_at }) =>
            createUrlEntry(`/teams/${slug}`, toIso(updated_at ?? created_at), 'daily', '0.7'))
        const leagueUrls = leagueRows.map(({ slug, updated_at, created_at }) =>
            createUrlEntry(`/leagues/${slug}`, toIso(updated_at ?? created_at), 'daily', '0.6'))

        const patchUrls = patchRows.map(({ patch, last_seen }) =>
            createUrlEntry(`/probuilds/patch/${patch}`, toIso(last_seen), 'daily', '0.6'))

        if (patchUrls.length > 0) {
            sitemapFiles.push({ path: 'sitemaps/patches.xml', entries: patchUrls, lastmod: fallbackDate })
        }

        sitemapFiles.push(...createChunkedSitemaps('players', playerUrls, fallbackDate))
        sitemapFiles.push(...createChunkedSitemaps('teams', teamUrls, fallbackDate))
        sitemapFiles.push(...createChunkedSitemaps('leagues', leagueUrls, fallbackDate))

        return sitemapFiles
    } catch (error) {
        console.warn('DB unavailable during sitemap generation, falling back to static and champion routes only.')
        console.warn(error instanceof Error ? error.message : String(error))
    }

    return sitemapFiles
}

function buildRobotsTxt() {
    return [
        'User-agent: *',
        'Allow: /',
        'Disallow: /dashboard',
        'Disallow: /dashboard/',
        'Disallow: /stream-overlay',
        '',
        `Sitemap: ${SITE_URL}/sitemap.xml`,
        '',
    ].join('\n')
}

async function main() {
    mkdirSync(PUBLIC_DIR, { recursive: true })
    rmSync(SITEMAPS_DIR, { recursive: true, force: true })
    mkdirSync(SITEMAPS_DIR, { recursive: true })

    const [sitemapFiles, robotsTxt] = await Promise.all([
        buildSitemaps(),
        Promise.resolve(buildRobotsTxt()),
    ])

    for (const file of sitemapFiles) {
        writeFileSync(resolve(PUBLIC_DIR, file.path), createSitemapXml(file.entries))
        console.log(`Generated ${resolve(PUBLIC_DIR, file.path)}`)
    }

    writeFileSync(SITEMAP_INDEX_PATH, createSitemapIndexXml(sitemapFiles))
    writeFileSync(ROBOTS_PATH, robotsTxt)

    console.log(`Generated ${SITEMAP_INDEX_PATH}`)
    console.log(`Generated ${ROBOTS_PATH}`)
}

main().catch((error) => {
    console.error(error)
    process.exit(1)
})
