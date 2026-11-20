import type {
    SearchChampionResult,
    SearchLeagueResult,
    SearchPlayerResult,
    SearchResults,
    SearchSummonerResult,
    SearchTeamResult,
} from '@prosbase/types'
import { db, leagues, playerNationalities, players, summoners, summonerNameChangeLogs, teams } from '@prosbase/db'
import { and, eq, inArray, isNull, or, sql, type SQLWrapper } from 'drizzle-orm'
import { filterChampions, getChampionList } from '../../lib/champions.ts'
import { prefixPattern } from '../../lib/like-pattern.ts'
import { createLogger } from '../../logger.ts'

const log = createLogger('search')

export const MIN_QUERY_LENGTH = 2
const RESULT_LIMIT = 8
// Prefix match catches the common case cheaply; trigram similarity catches
// misspellings ("fkaer" -> Faker), which matter a lot for esports handles.
//
// The fuzzy arm is the `%` operator, not similarity() >= n, because only the operator can
// use the gin_trgm_ops indexes. Its cut-off is pg_trgm.similarity_threshold, set to 0.2 for
// the whole database by packages/db/scripts/ensure-extensions.ts; without that setting `%`
// uses pg_trgm's default of 0.3 and finds fewer misspellings, it does not fail.
//
// Why 0.2, measured: Chovy/chovi 0.50, Impact/impakt 0.40, Caps/kaps 0.25, Faker/fkaer
// 0.20 (letter transposition), LEC/"lee sang" 0.18 (coincidental noise from a short
// abbreviation). `%` compares with >=, so transpositions at exactly 0.20 pass while the
// 0.18 noise band is excluded.
function matches(column: SQLWrapper, query: string) {
    return or(sql`${column} ILIKE ${prefixPattern(query)}`, sql`${column} % ${query}`)
}

// Exact hit first, then prefix hits, then fuzzy by similarity score.
function relevance(column: SQLWrapper, query: string) {
    return [
        sql`(lower(${column}) = lower(${query})) desc`,
        sql`(${column} ILIKE ${prefixPattern(query)}) desc`,
        sql`similarity(${column}, ${query}) desc`,
    ]
}

// Players are found by roster name, real name, or their exact slug ("ham-1" picks one
// of several Hams). Shared with the dashboard's player search.
export function playerMatches(query: string) {
    return or(sql`${players.slug} = lower(${query})`, matches(players.rosterName, query), matches(players.realName, query))!
}

export function playerRelevance(query: string) {
    return [
        sql`(${players.slug} = lower(${query})) desc`,
        // Exact and prefix hits must outrank similarity across BOTH name fields.
        // Scoring by similarity first lets a fuzzy hit ("tt1") beat a prefix hit
        // ("T1SO") for the query "t1", which is never what the user meant.
        sql`(lower(coalesce(${players.rosterName}, '')) = lower(${query}) or lower(coalesce(${players.realName}, '')) = lower(${query})) desc`,
        sql`(coalesce(${players.rosterName}, '') ILIKE ${prefixPattern(query)} or coalesce(${players.realName}, '') ILIKE ${prefixPattern(query)}) desc`,
        sql`greatest(similarity(coalesce(${players.rosterName}, ''), ${query}), similarity(coalesce(${players.realName}, ''), ${query})) desc`,
    ]
}

async function searchPlayers(query: string): Promise<SearchPlayerResult[]> {
    const rows = await db
        .select({
            id: players.id,
            slug: players.slug,
            rosterName: players.rosterName,
            realName: players.realName,
            role: players.role,
            photo: players.photo,
            isRetired: players.isRetired,
            teamName: teams.name,
            teamSlug: teams.slug,
            teamLogo: teams.logo,
        })
        .from(players)
        .leftJoin(teams, and(eq(players.teamId, teams.id), eq(teams.isDisbanded, false)))
        .where(and(isNull(players.deathdate), playerMatches(query)))
        .orderBy(...playerRelevance(query))
        .limit(RESULT_LIMIT)

    if (rows.length === 0) return []

    const nationalities = await db
        .select({ playerId: playerNationalities.playerId, code: playerNationalities.countryCode })
        .from(playerNationalities)
        .where(
            inArray(
                playerNationalities.playerId,
                rows.map((row) => row.id),
            ),
        )

    const nationalityMap = new Map<number, { code: string }[]>()
    for (const row of nationalities) {
        const list = nationalityMap.get(row.playerId) ?? []
        list.push({ code: row.code })
        nationalityMap.set(row.playerId, list)
    }

    return rows.map(({ teamName, teamSlug, teamLogo, ...player }) => ({
        ...player,
        team: teamName && teamSlug ? { name: teamName, slug: teamSlug, logo: teamLogo } : null,
        nationalities: nationalityMap.get(player.id) ?? [],
    }))
}

async function searchTeams(query: string): Promise<SearchTeamResult[]> {
    return db
        .select({
            id: teams.id,
            slug: teams.slug,
            name: teams.name,
            shortName: teams.shortName,
            logo: teams.logo,
            regionCode: teams.regionCode,
        })
        .from(teams)
        .where(and(eq(teams.isDisbanded, false), or(matches(teams.name, query), matches(teams.shortName, query))))
        .orderBy(
            // Short names are typed as exact abbreviations (T1, G2), so an exact
            // short-name hit should win outright.
            sql`(lower(coalesce(${teams.shortName}, '')) = lower(${query})) desc`,
            ...relevance(teams.name, query),
        )
        .limit(RESULT_LIMIT)
}

async function searchLeagues(query: string): Promise<SearchLeagueResult[]> {
    return db
        .select({
            id: leagues.id,
            slug: leagues.slug,
            name: leagues.name,
            shortName: leagues.shortName,
            regionCode: leagues.regionCode,
        })
        .from(leagues)
        .where(or(matches(leagues.name, query), matches(leagues.shortName, query)))
        .orderBy(sql`(lower(coalesce(${leagues.shortName}, '')) = lower(${query})) desc`, ...relevance(leagues.name, query))
        .limit(RESULT_LIMIT)
}

// Riot IDs are written "Name#TAG". Searching the whole string against game_name alone
// would never match, so the tag is split off and applied as its own condition.
export function parseRiotId(query: string) {
    const hashIndex = query.indexOf('#')
    if (hashIndex < 0) return { name: query, tagLine: null }

    const name = query.slice(0, hashIndex).trim()
    const tagLine = query.slice(hashIndex + 1).trim()
    return { name: name || query, tagLine: tagLine || null }
}

async function searchSummoners(query: string): Promise<SearchSummonerResult[]> {
    const { name, tagLine } = parseRiotId(query)
    if (name.length < MIN_QUERY_LENGTH) return []

    const nameCondition = tagLine
        ? and(matches(summoners.gameName, name), sql`${summoners.tagLine} ILIKE ${prefixPattern(tagLine)}`)
        : matches(summoners.gameName, name)

    const columns = {
        id: summoners.id,
        gameName: summoners.gameName,
        tagLine: summoners.tagLine,
        region: summoners.region,
        rank: summoners.rank,
        leaguePoints: summoners.leaguePoints,
        profileIcon: summoners.profileIcon,
        playerSlug: players.slug,
        playerRosterName: players.rosterName,
        playerPhoto: players.photo,
    }

    // Two passes: current Riot IDs, then IDs the account used to have. Roster name history
    // is not stored anywhere, but summoner renames are logged, so an abandoned Riot ID
    // still leads to the right account.
    const [current, renamed] = await Promise.all([
        db
            .select(columns)
            .from(summoners)
            .leftJoin(players, and(eq(summoners.playerId, players.id), isNull(players.deathdate)))
            .where(nameCondition)
            .orderBy(
                sql`(lower(${summoners.gameName}) = lower(${name})) desc`,
                sql`(${summoners.gameName} ILIKE ${prefixPattern(name)}) desc`,
                sql`(${summoners.playerId} is not null) desc`,
                sql`similarity(${summoners.gameName}, ${name}) desc`,
            )
            .limit(RESULT_LIMIT),
        db
            .selectDistinctOn([summoners.id], { ...columns, previousName: summonerNameChangeLogs.oldGameName })
            .from(summonerNameChangeLogs)
            .innerJoin(summoners, eq(summonerNameChangeLogs.summonerId, summoners.id))
            .leftJoin(players, and(eq(summoners.playerId, players.id), isNull(players.deathdate)))
            .where(sql`${summonerNameChangeLogs.oldGameName} ILIKE ${prefixPattern(name)}`)
            .orderBy(summoners.id, sql`${summonerNameChangeLogs.createdAt} desc`)
            .limit(RESULT_LIMIT),
    ])

    const toResult = (row: (typeof current)[number] & { previousName?: string }): SearchSummonerResult => ({
        id: row.id,
        gameName: row.gameName,
        tagLine: row.tagLine,
        region: row.region,
        rank: row.rank,
        leaguePoints: row.leaguePoints,
        profileIcon: row.profileIcon,
        previousName: row.previousName ?? null,
        player: row.playerSlug ? { slug: row.playerSlug, rosterName: row.playerRosterName, photo: row.playerPhoto } : null,
    })

    // Three tiers, because a former-name hit means someone deliberately typed a name that
    // is no longer in use — it must outrank fuzzy noise on current names. Merging current
    // hits first regardless let 8 loose trigram matches bury the rename hit entirely.
    const startsWithQuery = (row: { gameName: string }) => row.gameName.toLowerCase().startsWith(name.toLowerCase())

    const merged = new Map<string, SearchSummonerResult>()
    for (const row of current) {
        if (startsWithQuery(row)) merged.set(row.id, toResult(row))
    }
    for (const row of renamed) {
        if (!merged.has(row.id)) merged.set(row.id, toResult(row))
    }
    for (const row of current) {
        if (!merged.has(row.id)) merged.set(row.id, toResult(row))
    }

    return [...merged.values()].slice(0, RESULT_LIMIT)
}

// Champions live in ddragon, not the database, so they are filtered in memory
// from the shared 24h champion cache.
async function searchChampions(query: string): Promise<SearchChampionResult[]> {
    return filterChampions(await getChampionList(), query, RESULT_LIMIT)
}

export async function search(rawQuery: string): Promise<SearchResults> {
    const query = rawQuery.trim()
    if (query.length < MIN_QUERY_LENGTH) {
        return { players: [], teams: [], leagues: [], champions: [], summoners: [] }
    }

    const [playerResults, teamResults, leagueResults, championResults, summonerResults] = await Promise.all([
        searchPlayers(query),
        searchTeams(query),
        searchLeagues(query),
        // ddragon is a third party; a fetch failure must not take the whole search down.
        searchChampions(query).catch((error: unknown): SearchChampionResult[] => {
            log.warn({ err: error }, 'Champion list unavailable, searching without champions')
            return []
        }),
        searchSummoners(query),
    ])

    return {
        players: playerResults,
        teams: teamResults,
        leagues: leagueResults,
        champions: championResults,
        summoners: summonerResults,
    }
}
