import type {
    SearchChampionResult,
    SearchLeagueResult,
    SearchPlayerResult,
    SearchResults,
    SearchTeamResult,
} from '@prosbase/types'
import { db, leagues, playerNationalities, players, teams } from '@prosbase/db'
import { and, eq, inArray, isNull, or, sql, type SQLWrapper } from 'drizzle-orm'
import { filterChampions, getChampionList } from '../lib/champions.ts'

export const MIN_QUERY_LENGTH = 2
const RESULT_LIMIT = 8
// Measured: Chovy/chovi 0.50, Impact/impakt 0.40, Caps/kaps 0.25,
// Faker/fkaer 0.20 (letter transposition), LEC/"lee sang" 0.18 (coincidental
// noise from a short abbreviation). The comparison is >= so transpositions at
// exactly 0.20 pass while the 0.18 noise band is excluded.
const SIMILARITY_THRESHOLD = 0.2

// Prefix match catches the common case cheaply; trigram similarity catches
// misspellings ("fkaer" -> Faker), which matter a lot for esports handles.
function matches(column: SQLWrapper, query: string) {
    return or(
        sql`${column} ILIKE ${`${query}%`}`,
        sql`similarity(${column}, ${query}) >= ${SIMILARITY_THRESHOLD}`,
    )
}

// Exact hit first, then prefix hits, then fuzzy by similarity score.
function relevance(column: SQLWrapper, query: string) {
    return [
        sql`(lower(${column}) = lower(${query})) desc`,
        sql`(${column} ILIKE ${`${query}%`}) desc`,
        sql`similarity(${column}, ${query}) desc`,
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
        .where(and(
            isNull(players.deathdate),
            or(matches(players.rosterName, query), matches(players.realName, query)),
        ))
        .orderBy(
            // Exact and prefix hits must outrank similarity across BOTH name fields.
            // Scoring by similarity first lets a fuzzy hit ("tt1") beat a prefix hit
            // ("T1SO") for the query "t1", which is never what the user meant.
            sql`(lower(coalesce(${players.rosterName}, '')) = lower(${query}) or lower(coalesce(${players.realName}, '')) = lower(${query})) desc`,
            sql`(coalesce(${players.rosterName}, '') ILIKE ${`${query}%`} or coalesce(${players.realName}, '') ILIKE ${`${query}%`}) desc`,
            sql`greatest(similarity(coalesce(${players.rosterName}, ''), ${query}), similarity(coalesce(${players.realName}, ''), ${query})) desc`,
        )
        .limit(RESULT_LIMIT)

    if (rows.length === 0) return []

    const nationalities = await db
        .select({ playerId: playerNationalities.playerId, code: playerNationalities.countryCode })
        .from(playerNationalities)
        .where(inArray(playerNationalities.playerId, rows.map(row => row.id)))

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
        .where(and(
            eq(teams.isDisbanded, false),
            or(matches(teams.name, query), matches(teams.shortName, query)),
        ))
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
        .orderBy(
            sql`(lower(coalesce(${leagues.shortName}, '')) = lower(${query})) desc`,
            ...relevance(leagues.name, query),
        )
        .limit(RESULT_LIMIT)
}

// Champions live in ddragon, not the database, so they are filtered in memory
// from the shared 24h champion cache.
async function searchChampions(query: string): Promise<SearchChampionResult[]> {
    return filterChampions(await getChampionList(), query, RESULT_LIMIT)
}

export async function search(rawQuery: string): Promise<SearchResults> {
    const query = rawQuery.trim()
    if (query.length < MIN_QUERY_LENGTH) {
        return { players: [], teams: [], leagues: [], champions: [] }
    }

    const [playerResults, teamResults, leagueResults, championResults] = await Promise.all([
        searchPlayers(query),
        searchTeams(query),
        searchLeagues(query),
        // ddragon is a third party; a fetch failure must not take the whole search down.
        searchChampions(query).catch(() => [] as SearchChampionResult[]),
    ])

    return {
        players: playerResults,
        teams: teamResults,
        leagues: leagueResults,
        champions: championResults,
    }
}
