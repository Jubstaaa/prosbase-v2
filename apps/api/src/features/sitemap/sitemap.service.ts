import {
    db,
    leagues,
    playerPentakillVideos,
    players,
    scoreboardPlayers,
    summoners,
    teams,
} from '@prosbase/db'
import { ROLES, SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { desc, eq, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'

import { getChampionList } from '../../domain/champions.ts'
import { getPatchesWithLastPlayed } from '../../domain/patches.ts'
import { env } from '../../env.ts'
import { ttlLoader } from '../../lib/ttl-loader.ts'
import { createLogger } from '../../logger.ts'
import { visiblePlayerCondition } from '../players/visibility.ts'

const log = createLogger('sitemap')

const URLS_PER_FILE = 10_000
const REBUILD_AFTER_MS = 60 * 60 * 1000

export interface SitemapData {
    championIds: string[]
    leagues: SlugRow[]
    patches: { lastmod: Date | null; patch: string }[]
    players: PlayerRow[]
    teams: SlugRow[]
}

interface PlayerRow extends SlugRow {
    hasPentakills: boolean
    hasStats: boolean
    hasSummoners: boolean
}

interface SlugRow {
    lastmod: Date | null
    slug: string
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

    ...SUMMONER_REGIONS.map(({ code }): [string, string, string] => [
        `/leaderboards/${code.toLowerCase()}`,
        'hourly',
        '0.7',
    ]),
    ...ROLES.map((role): [string, string, string] => [
        `/pros/${role}`,
        'daily',
        '0.7',
    ]),
]

const urlEntry = (
    siteUrl: string,
    path: string,
    lastmod: string,
    changefreq: string,
    priority: string
) => `  <url>
    <loc>${Bun.escapeHTML(`${siteUrl}${path}`)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`

export function renderSitemaps(
    siteUrl: string,
    data: SitemapData,
    now: Date
): Map<string, string> {
    const nowIso = now.toISOString()
    const iso = (date: Date | null) => (date ? date.toISOString() : nowIso)
    const url = (
        path: string,
        lastmod: string,
        changefreq: string,
        priority: string
    ) => urlEntry(siteUrl, path, lastmod, changefreq, priority)

    const files = new Map<string, string[]>()
    const add = (name: string, entries: string[]) => {
        if (entries.length > 0) files.set(`sitemaps/${name}.xml`, entries)
    }
    const addChunked = (name: string, entries: string[]) => {
        chunk(entries, URLS_PER_FILE).forEach((group, index) => {
            add(`${name}-${index}`, group)
        })
    }

    add(
        'static',
        STATIC_ROUTES.map(([path, changefreq, priority]) =>
            url(path, nowIso, changefreq, priority)
        )
    )
    add(
        'champions',
        data.championIds.map(id =>
            url(`/champions/${id}`, nowIso, 'daily', '0.7')
        )
    )
    add(
        'patches',
        data.patches.map(({ lastmod, patch }) =>
            url(`/probuilds/patch/${patch}`, iso(lastmod), 'daily', '0.6')
        )
    )
    addChunked(
        'players',
        data.players.flatMap(player =>
            playerEntries(url, iso(player.lastmod), player)
        )
    )
    addChunked(
        'teams',
        data.teams.map(({ lastmod, slug }) =>
            url(`/teams/${slug}`, iso(lastmod), 'daily', '0.7')
        )
    )
    addChunked(
        'leagues',
        data.leagues.map(({ lastmod, slug }) =>
            url(`/leagues/${slug}`, iso(lastmod), 'daily', '0.6')
        )
    )

    const documents = new Map<string, string>()
    documents.set(
        'sitemap.xml',
        renderIndex(siteUrl, [...files.keys()], nowIso)
    )
    for (const [name, entries] of files) {
        documents.set(
            name,
            `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`
        )
    }
    return documents
}

function playerEntries(
    url: (
        path: string,
        lastmod: string,
        changefreq: string,
        priority: string
    ) => string,
    date: string,
    { hasPentakills, hasStats, hasSummoners, slug }: PlayerRow
) {
    const base = `/player/${slug}`
    return [
        url(base, date, 'daily', '0.7'),
        ...(hasStats ? [url(`${base}/stats`, date, 'daily', '0.6')] : []),
        ...(hasSummoners
            ? [
                  url(`${base}/probuilds`, date, 'daily', '0.6'),
                  url(`${base}/records`, date, 'weekly', '0.5'),
              ]
            : []),
        ...(hasSummoners && hasPentakills
            ? [url(`${base}/pentakills`, date, 'weekly', '0.5')]
            : []),
    ]
}

function renderIndex(siteUrl: string, names: string[], nowIso: string) {
    const index = names
        .map(
            name => `  <sitemap>
    <loc>${Bun.escapeHTML(`${siteUrl}/${name}`)}</loc>
    <lastmod>${nowIso}</lastmod>
  </sitemap>`
        )
        .join('\n')
    return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${index}
</sitemapindex>
`
}

const rowDate = ({
    createdAt,
    updatedAt,
}: {
    createdAt: Date
    updatedAt: Date | null
}) => updatedAt ?? createdAt

const has = (
    table:
        | typeof playerPentakillVideos
        | typeof scoreboardPlayers
        | typeof summoners
) =>
    sql<boolean>`exists (select 1 from ${table} where ${eq(table.playerId, players.id)})`.mapWith(
        Boolean
    )

let lastChampionIds: string[] = []

async function buildSitemaps() {
    try {
        return renderSitemaps(env.SITE_URL, await loadSitemapData(), new Date())
    } catch (error) {
        log.error({ err: error }, 'Sitemap rebuild failed')
        throw error
    }
}

async function loadChampionIds(): Promise<string[]> {
    try {
        lastChampionIds = (await getChampionList()).map(champion => champion.id)
    } catch (error) {
        log.error(
            { err: error, kept: lastChampionIds.length },
            'Champion list unavailable, keeping the last one in the sitemap'
        )
    }
    return lastChampionIds
}

async function loadSitemapData(): Promise<SitemapData> {
    const [playerRows, teamRows, leagueRows, patches, championIds] =
        await Promise.all([
            db
                .select({
                    createdAt: players.createdAt,
                    hasPentakills: has(playerPentakillVideos),
                    hasStats: has(scoreboardPlayers),
                    hasSummoners: has(summoners),
                    slug: players.slug,
                    updatedAt: players.updatedAt,
                })
                .from(players)

                .where(visiblePlayerCondition())
                .orderBy(desc(players.updatedAt), desc(players.createdAt)),
            db
                .select({
                    createdAt: teams.createdAt,
                    slug: teams.slug,
                    updatedAt: teams.updatedAt,
                })
                .from(teams)
                .orderBy(desc(teams.updatedAt), desc(teams.createdAt)),
            db
                .select({
                    createdAt: leagues.createdAt,
                    slug: leagues.slug,
                    updatedAt: leagues.updatedAt,
                })
                .from(leagues)
                .orderBy(desc(leagues.updatedAt), desc(leagues.createdAt)),
            getPatchesWithLastPlayed(),
            loadChampionIds(),
        ])

    return {
        championIds,
        leagues: leagueRows.map(row => ({
            lastmod: rowDate(row),
            slug: row.slug,
        })),
        patches: patches.map(({ lastPlayed, patch }) => ({
            lastmod: lastPlayed,
            patch,
        })),
        players: playerRows.map(row => ({
            hasPentakills: row.hasPentakills,
            hasStats: row.hasStats,
            hasSummoners: row.hasSummoners,
            lastmod: rowDate(row),
            slug: row.slug,
        })),
        teams: teamRows.map(row => ({ lastmod: rowDate(row), slug: row.slug })),
    }
}

const loadSitemaps = ttlLoader(REBUILD_AFTER_MS, buildSitemaps, {
    serveStale: true,
})

export function clearSitemapCache() {
    loadSitemaps.clear()
}

export async function getSitemapFile(
    name: string
): Promise<string | undefined> {
    return (await loadSitemaps()).get(name)
}

export function resetSitemapState() {
    loadSitemaps.clear()
    lastChampionIds = []
}
