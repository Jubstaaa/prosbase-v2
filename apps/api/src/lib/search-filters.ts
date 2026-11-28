import { db, leagues, players, summoners, teams } from '@prosbase/db'
import { inArray, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm'

import {
    matches,
    playerMatches,
    relevanceScore,
    requireCondition,
    summonerMatches,
} from './fuzzy-search.ts'

export function parseRiotId(query: string) {
    const hashIndex = query.indexOf('#')
    if (hashIndex < 0) return { name: query, tagLine: null }

    const name = query.slice(0, hashIndex).trim()
    const tagLine = query.slice(hashIndex + 1).trim()
    return { name: name || query, tagLine: tagLine || null }
}

export function playerFilter(term: string): SQL {
    return requireCondition(
        or(
            playerNameFilter(term),
            inArray(
                players.id,
                db
                    .select({ id: summoners.playerId })
                    .from(summoners)
                    .where(summonerFilter(term))
            )
        )
    )
}

export function summonerFilter(term: string): SQL {
    const { name, tagLine } = parseRiotId(term.trim())
    return summonerMatches(name, tagLine)
}

function playerNameFilter(term: string): SQL {
    return playerMatches(parseRiotId(term.trim()).name)
}

export const SUMMONER_SEARCH_LIMIT = 1000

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
    return [...rows].map(row => row.id)
}

export function leagueFilter(term: string): SQL {
    return slugOrNamesFilter(
        leagues.slug,
        leagues.name,
        leagues.shortName,
        term
    )
}

export function teamFilter(term: string): SQL {
    return slugOrNamesFilter(teams.slug, teams.name, teams.shortName, term)
}

function slugOrNamesFilter(
    slug: SQLWrapper,
    name: SQLWrapper,
    shortName: SQLWrapper,
    term: string
): SQL {
    const query = term.trim()
    return requireCondition(
        or(
            sql`${slug} = lower(${query})`,
            matches(name, query),
            matches(shortName, query)
        )
    )
}
