import { db, leagues, playerPentakillVideos, players, scoreboardPlayers, summoners, teams } from '@prosbase/db'
import { ROLES, SUMMONER_REGIONS } from '@prosbase/shared'
import { chunk } from 'es-toolkit'
import { desc, eq, sql } from 'drizzle-orm'
import { env } from '../../env.ts'
import { createLogger } from '../../logger.ts'
import { getChampionList } from '../../lib/champions.ts'
import { getPatchesWithLastPlayed } from '../../lib/patches.ts'
import { visiblePlayerCondition } from '../players/visibility.ts'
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

// Sitemaps are served as files under /sitemaps, so each name maps to one rendered document.
export function renderSitemaps(siteUrl: string, data: SitemapData, now: Date): Map<string, string> {
    const nowIso = now.toISOString()
    const iso = (date: Date | null) => (date ? date.toISOString() : nowIso)
    const url = (path: string, lastmod: string, changefreq: string, priority: string) => `  <url>
    <loc>${Bun.escapeHTML(`${siteUrl}${path}`)}</loc>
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
    <loc>${Bun.escapeHTML(`${siteUrl}/${name}`)}</loc>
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

const rowDate = ({ updatedAt, createdAt }: { updatedAt: Date | null; createdAt: Date }) => updatedAt ?? createdAt

// One probe per player on each index, so the cost follows the player count rather than the
// size of summoners or scoreboard_players, which a DISTINCT over player_id would read whole.
// The condition goes through eq(): Drizzle leaves top-level columns of a select field
// unqualified, where "id" would bind to the inner table.
const has = (table: typeof summoners | typeof playerPentakillVideos | typeof scoreboardPlayers) =>
    sql<boolean>`exists (select 1 from ${table} where ${eq(table.playerId, players.id)})`.mapWith(Boolean)

// Data Dragon is a third party, and the sitemap is cached for an hour: an outage must not drop
// the champion pages for that hour, so the last list that loaded stands in for it.
let lastChampionIds: string[] = []

async function loadChampionIds(): Promise<string[]> {
    try {
        lastChampionIds = (await getChampionList()).map((champion) => champion.id)
    } catch (error) {
        log.error({ err: error, kept: lastChampionIds.length }, 'Champion list unavailable, keeping the last one in the sitemap')
    }
    return lastChampionIds
}

async function loadSitemapData(): Promise<SitemapData> {
    const [playerRows, teamRows, leagueRows, patches, championIds] = await Promise.all([
        db
            .select({
                slug: players.slug,
                updatedAt: players.updatedAt,
                createdAt: players.createdAt,
                hasSummoners: has(summoners),
                hasPentakills: has(playerPentakillVideos),
                hasStats: has(scoreboardPlayers),
            })
            .from(players)
            // The player pages answer 404 for anyone else, so they are not listed.
            .where(visiblePlayerCondition())
            .orderBy(desc(players.updatedAt), desc(players.createdAt)),
        db
            .select({ slug: teams.slug, updatedAt: teams.updatedAt, createdAt: teams.createdAt })
            .from(teams)
            .orderBy(desc(teams.updatedAt), desc(teams.createdAt)),
        db
            .select({ slug: leagues.slug, updatedAt: leagues.updatedAt, createdAt: leagues.createdAt })
            .from(leagues)
            .orderBy(desc(leagues.updatedAt), desc(leagues.createdAt)),
        getPatchesWithLastPlayed(),
        loadChampionIds(),
    ])

    return {
        players: playerRows.map((row) => ({
            slug: row.slug,
            lastmod: rowDate(row),
            hasStats: row.hasStats,
            hasSummoners: row.hasSummoners,
            hasPentakills: row.hasPentakills,
        })),
        teams: teamRows.map((row) => ({ slug: row.slug, lastmod: rowDate(row) })),
        leagues: leagueRows.map((row) => ({ slug: row.slug, lastmod: rowDate(row) })),
        patches: patches.map(({ patch, lastPlayed }) => ({ patch, lastmod: lastPlayed })),
        championIds,
    }
}

async function buildSitemaps() {
    try {
        return renderSitemaps(env.SITE_URL, await loadSitemapData(), new Date())
    } catch (error) {
        // A reload behind a stale copy has no caller to report to, so it is logged here.
        log.error({ err: error }, 'Sitemap rebuild failed')
        throw error
    }
}

// Crawlers get the last good copy while it rebuilds, or when a rebuild fails.
const loadSitemaps = ttlLoader(REBUILD_AFTER_MS, buildSitemaps, { serveStale: true })

// The built files only; the last good champion list survives, as it does a rebuild.
export function clearSitemapCache() {
    loadSitemaps.clear()
}

// Everything the module remembers, for tests that must start from nothing.
export function resetSitemapState() {
    loadSitemaps.clear()
    lastChampionIds = []
}

export async function getSitemapFile(name: string): Promise<string | undefined> {
    return (await loadSitemaps()).get(name)
}
