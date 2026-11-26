import { db, leagues, matchInfo, playerPentakillVideos, players, scoreboardPlayers, summoners, teams } from '@prosbase/db'
import { ROLES, SUMMONER_REGIONS } from '@prosbase/shared'
import { chunk } from 'es-toolkit'
import { desc, isNotNull, max } from 'drizzle-orm'
import { env } from '../../env.ts'
import { createLogger } from '../../logger.ts'
import { getChampionList } from '../../lib/champions.ts'
import { ttlLoader } from '../../lib/ttl-loader.ts'

const log = createLogger('sitemap')

// The sitemap protocol allows 50,000 URLs per file; 10,000 keeps each file small to fetch.
const URLS_PER_FILE = 10_000
const REBUILD_AFTER_MS = 60 * 60 * 1000

interface SlugRow {
    slug: string
    lastmod: Date | null
}

interface PlayerRow extends SlugRow {
    hasStats: boolean
    hasSummoners: boolean
    hasPentakills: boolean
}

export interface SitemapData {
    players: PlayerRow[]
    teams: SlugRow[]
    leagues: SlugRow[]
    patches: { patch: string; lastmod: Date | null }[]
    championIds: string[]
}

const STATIC_ROUTES: [path: string, changefreq: string, priority: string][] = [
    ['/', 'daily', '1.0'],
    ['/leaderboards', 'hourly', '0.9'],
    ['/probuilds', 'hourly', '0.9'],
    ['/pentakills', 'daily', '0.7'],
    ['/pros', 'daily', '0.9'],
    ['/teams', 'daily', '0.8'],
    ['/champions', 'daily', '0.8'],
    ['/leagues', 'daily', '0.8'],
    ['/streams', 'hourly', '0.8'],
    ['/live', 'hourly', '0.8'],
    ['/esports', 'hourly', '0.8'],
    ['/ghosts', 'hourly', '0.7'],
    ['/about', 'monthly', '0.5'],
    ['/privacy-policy', 'yearly', '0.2'],
    ['/terms-of-service', 'yearly', '0.2'],
    ['/cookies', 'yearly', '0.2'],
    // Editorial landing pages: one per region and per role, each with its own
    // server-rendered heading and intro from the meta templates.
    ...SUMMONER_REGIONS.map(({ code }): [string, string, string] => [`/leaderboards/${code.toLowerCase()}`, 'hourly', '0.7']),
    ...ROLES.map((role): [string, string, string] => [`/pros/${role}`, 'daily', '0.7']),
]

function xmlEscape(value: string) {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;')
}

// Sitemaps are served as files under /sitemaps, so each name maps to one rendered document.
export function renderSitemaps(siteUrl: string, data: SitemapData, now: Date): Map<string, string> {
    const nowIso = now.toISOString()
    const iso = (date: Date | null) => (date ? date.toISOString() : nowIso)
    const url = (path: string, lastmod: string, changefreq: string, priority: string) => `  <url>
    <loc>${xmlEscape(`${siteUrl}${path}`)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`

    const files = new Map<string, string[]>()
    const add = (name: string, entries: string[]) => {
        if (entries.length > 0) files.set(`sitemaps/${name}.xml`, entries)
    }
    const addChunked = (name: string, entries: string[]) => {
        chunk(entries, URLS_PER_FILE).forEach((group, index) => add(`${name}-${index}`, group))
    }

    add(
        'static',
        STATIC_ROUTES.map(([path, changefreq, priority]) => url(path, nowIso, changefreq, priority)),
    )
    add(
        'champions',
        data.championIds.map((id) => url(`/champions/${id}`, nowIso, 'daily', '0.7')),
    )
    add(
        'patches',
        data.patches.map(({ patch, lastmod }) => url(`/probuilds/patch/${patch}`, iso(lastmod), 'daily', '0.6')),
    )
    addChunked(
        'players',
        data.players.flatMap(({ slug, lastmod, hasStats, hasSummoners, hasPentakills }) => {
            const date = iso(lastmod)
            const base = `/player/${slug}`
            return [
                url(base, date, 'daily', '0.7'),
                ...(hasStats ? [url(`${base}/stats`, date, 'daily', '0.6')] : []),
                ...(hasSummoners ? [url(`${base}/probuilds`, date, 'daily', '0.6'), url(`${base}/records`, date, 'weekly', '0.5')] : []),
                ...(hasSummoners && hasPentakills ? [url(`${base}/pentakills`, date, 'weekly', '0.5')] : []),
            ]
        }),
    )
    addChunked(
        'teams',
        data.teams.map(({ slug, lastmod }) => url(`/teams/${slug}`, iso(lastmod), 'daily', '0.7')),
    )
    addChunked(
        'leagues',
        data.leagues.map(({ slug, lastmod }) => url(`/leagues/${slug}`, iso(lastmod), 'daily', '0.6')),
    )

    const documents = new Map<string, string>()
    const index = [...files.keys()]
        .map(
            (name) => `  <sitemap>
    <loc>${xmlEscape(`${siteUrl}/${name}`)}</loc>
    <lastmod>${nowIso}</lastmod>
  </sitemap>`,
        )
        .join('\n')
    documents.set(
        'sitemap.xml',
        `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${index}
</sitemapindex>
`,
    )
    for (const [name, entries] of files) {
        documents.set(
            name,
            `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`,
        )
    }
    return documents
}

const idSet = (rows: { playerId: number | null }[]) => new Set(rows.map((row) => row.playerId))

const rowDate = ({ updatedAt, createdAt }: { updatedAt: Date | null; createdAt: Date }) => updatedAt ?? createdAt

async function loadSitemapData(): Promise<SitemapData> {
    const [playerRows, withSummoners, withPentakills, withStats, teamRows, leagueRows, patchRows, championIds] = await Promise.all([
        db
            .select({ id: players.id, slug: players.slug, updatedAt: players.updatedAt, createdAt: players.createdAt })
            .from(players)
            .orderBy(desc(players.updatedAt), desc(players.createdAt)),
        db.selectDistinct({ playerId: summoners.playerId }).from(summoners).where(isNotNull(summoners.playerId)).then(idSet),
        db.selectDistinct({ playerId: playerPentakillVideos.playerId }).from(playerPentakillVideos).then(idSet),
        db.selectDistinct({ playerId: scoreboardPlayers.playerId }).from(scoreboardPlayers).then(idSet),
        db
            .select({ slug: teams.slug, updatedAt: teams.updatedAt, createdAt: teams.createdAt })
            .from(teams)
            .orderBy(desc(teams.updatedAt), desc(teams.createdAt)),
        db
            .select({ slug: leagues.slug, updatedAt: leagues.updatedAt, createdAt: leagues.createdAt })
            .from(leagues)
            .orderBy(desc(leagues.updatedAt), desc(leagues.createdAt)),
        db
            .select({ patch: matchInfo.patch, lastmod: max(matchInfo.gameStartTime) })
            .from(matchInfo)
            .where(isNotNull(matchInfo.patch))
            .groupBy(matchInfo.patch)
            .orderBy(desc(max(matchInfo.gameStartTime))),
        // Data Dragon is a third party: without it the champion pages are left out, not the sitemap.
        getChampionList().then(
            (list) => list.map((champion) => champion.id),
            (error: unknown) => {
                log.warn({ err: error }, 'Champion list unavailable, leaving champion pages out of the sitemap')
                return []
            },
        ),
    ])

    return {
        players: playerRows.map((row) => ({
            slug: row.slug,
            lastmod: rowDate(row),
            hasStats: withStats.has(row.id),
            hasSummoners: withSummoners.has(row.id),
            hasPentakills: withPentakills.has(row.id),
        })),
        teams: teamRows.map((row) => ({ slug: row.slug, lastmod: rowDate(row) })),
        leagues: leagueRows.map((row) => ({ slug: row.slug, lastmod: rowDate(row) })),
        patches: patchRows.flatMap(({ patch, lastmod }) => (patch ? [{ patch, lastmod }] : [])),
        championIds,
    }
}

const loadSitemaps = ttlLoader(REBUILD_AFTER_MS, async () => renderSitemaps(env.SITE_URL, await loadSitemapData(), new Date()))

export function clearSitemapCache() {
    loadSitemaps.clear()
}

export async function getSitemapFile(name: string): Promise<string | undefined> {
    return (await loadSitemaps()).get(name)
}
