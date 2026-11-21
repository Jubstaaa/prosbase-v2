import { db, leagues, players, summoners, teams } from '@prosbase/db'
import { and, ilike, inArray, or, sql, type SQL } from 'drizzle-orm'
import { containsPattern } from './like-pattern.ts'

// One definition of "matches the search box" for every list filter, so the dashboard,
// leaderboard, pros, pentakills and ghosts pages all find the same things the global
// search does: a player by slug ("ham-1"), roster or real name, or any Riot ID they own.

// Riot IDs are written "Name#TAG". Searching the whole string against game_name alone
// would never match, so the tag is split off and applied as its own condition.
export function parseRiotId(query: string) {
    const hashIndex = query.indexOf('#')
    if (hashIndex < 0) return { name: query, tagLine: null }

    const name = query.slice(0, hashIndex).trim()
    const tagLine = query.slice(hashIndex + 1).trim()
    return { name: name || query, tagLine: tagLine || null }
}

export function summonerFilter(term: string): SQL {
    const { name, tagLine } = parseRiotId(term.trim())
    const conditions = [ilike(summoners.gameName, containsPattern(name))]
    if (tagLine) conditions.push(ilike(summoners.tagLine, containsPattern(tagLine)))
    return and(...conditions)!
}

function playerNameFilter(term: string): SQL {
    const { name } = parseRiotId(term.trim())
    return or(
        sql`${players.slug} = lower(${name})`,
        ilike(players.rosterName, containsPattern(name)),
        ilike(players.realName, containsPattern(name)),
    )!
}

export function playerFilter(term: string): SQL {
    return or(
        playerNameFilter(term),
        inArray(players.id, db.select({ id: summoners.playerId }).from(summoners).where(summonerFilter(term))),
    )!
}

// Each puuid is one bind parameter of the caller's IN (...), and Postgres refuses a statement
// past 65,535 of them. A term matching more accounts than this narrows nothing anyway.
export const SUMMONER_SEARCH_LIMIT = 1000

// Summoner ids a search refers to: their own Riot ID, or their player's slug or names.
// Resolved up front for the match tables: an OR spanning summoners and players makes
// the planner misjudge the row count and scan every pentakill row (10s on 12.6M rows).
// The order sorts only the deduplicated matches, never the match tables, and makes the
// cap keep the same accounts on every request.
export async function findSummonerPuuids(term: string): Promise<string[]> {
    const rows = await db
        .select({ id: summoners.id })
        .from(summoners)
        .where(summonerFilter(term))
        .union(
            db
                .select({ id: summoners.id })
                .from(summoners)
                .where(inArray(summoners.playerId, db.select({ id: players.id }).from(players).where(playerNameFilter(term)))),
        )
        .orderBy(summoners.id)
        .limit(SUMMONER_SEARCH_LIMIT)
    return rows.map((row) => row.id)
}

export function teamFilter(term: string): SQL {
    const query = term.trim()
    return or(
        sql`${teams.slug} = lower(${query})`,
        ilike(teams.name, containsPattern(query)),
        ilike(teams.shortName, containsPattern(query)),
    )!
}

export function leagueFilter(term: string): SQL {
    const query = term.trim()
    return or(
        sql`${leagues.slug} = lower(${query})`,
        ilike(leagues.name, containsPattern(query)),
        ilike(leagues.shortName, containsPattern(query)),
    )!
}
