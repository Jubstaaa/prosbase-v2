import { db, leagues, players, summoners, teams } from '@prosbase/db'
import { inArray, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm'
import { matches, playerMatches, relevanceScore, summonerMatches } from './fuzzy-search.ts'

// One definition of "matches the search box" for every list filter, so the dashboard,
// leaderboard, pros, pentakills and ghosts pages all find the same things the global
// search does: a player by slug ("ham-1"), roster or real name, or any Riot ID they own,
// each name by prefix or trigram similarity (lib/fuzzy-search.ts). Both arms are served
// by the gin_trgm_ops indexes on those columns.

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
    return summonerMatches(name, tagLine)
}

function playerNameFilter(term: string): SQL {
    return playerMatches(parseRiotId(term.trim()).name)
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
// The order sorts only the matches, never the match tables. Most relevant first (exact,
// prefix, then similarity, as the global search ranks), so the cap keeps the account the
// search meant; ties by puuid keep the same accounts on every request.
export async function findSummonerPuuids(term: string): Promise<string[]> {
    const { name } = parseRiotId(term.trim())
    const rows = await db.execute<{ id: string }>(sql`
        select "id" from (
            select ${summoners.id} as "id", ${relevanceScore(summoners.gameName, name)} as "score"
            from ${summoners}
            where ${summonerFilter(term)}
            union all
            select ${summoners.id}, greatest((${players.slug} = lower(${name}))::int * 4, ${relevanceScore(players.rosterName, name)}, ${relevanceScore(players.realName, name)})
            from ${summoners} inner join ${players} on ${summoners.playerId} = ${players.id}
            where ${playerNameFilter(term)}
        ) matches
        group by "id"
        order by max("score") desc, "id" limit ${SUMMONER_SEARCH_LIMIT}`)
    return [...rows].map((row) => row.id)
}

function slugOrNamesFilter(slug: SQLWrapper, name: SQLWrapper, shortName: SQLWrapper, term: string): SQL {
    const query = term.trim()
    return or(sql`${slug} = lower(${query})`, matches(name, query), matches(shortName, query))!
}

export function teamFilter(term: string): SQL {
    return slugOrNamesFilter(teams.slug, teams.name, teams.shortName, term)
}

export function leagueFilter(term: string): SQL {
    return slugOrNamesFilter(leagues.slug, leagues.name, leagues.shortName, term)
}
