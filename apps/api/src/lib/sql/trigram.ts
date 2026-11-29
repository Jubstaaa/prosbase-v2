import { players, summoners } from '@prosbase/db'
import { and, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm'

import { prefixPattern } from './like-pattern.ts'

export function matches(column: SQLWrapper, query: string): SQL {
    return requireCondition(
        or(
            sql`${column} ILIKE ${prefixPattern(query)}`,
            sql`${column} % ${query}`
        )
    )
}

export function playerMatches(query: string) {
    return requireCondition(
        or(
            sql`${players.slug} = lower(${query})`,
            matches(players.rosterName, query),
            matches(players.realName, query)
        )
    )
}

export function playerRelevance(query: string) {
    return [
        sql`(${players.slug} = lower(${query})) desc`,

        sql`(lower(coalesce(${players.rosterName}, '')) = lower(${query}) or lower(coalesce(${players.realName}, '')) = lower(${query})) desc`,
        sql`(coalesce(${players.rosterName}, '') ILIKE ${prefixPattern(query)} or coalesce(${players.realName}, '') ILIKE ${prefixPattern(query)}) desc`,
        sql`greatest(similarity(coalesce(${players.rosterName}, ''), ${query}), similarity(coalesce(${players.realName}, ''), ${query})) desc`,
    ]
}

export function relevance(column: SQLWrapper, query: string) {
    return [
        sql`(lower(${column}) = lower(${query})) desc`,
        sql`(${column} ILIKE ${prefixPattern(query)}) desc`,
        sql`similarity(${column}, ${query}) desc`,
    ]
}

export function relevanceScore(column: SQLWrapper, query: string): SQL {
    const value = sql`coalesce(${column}, '')`
    return sql`((lower(${value}) = lower(${query}))::int * 2 + (${value} ILIKE ${prefixPattern(query)})::int + similarity(${value}, ${query}))`
}

export function requireCondition(condition: SQL | undefined): SQL {
    if (condition === undefined) {
        throw new Error('Expected at least one SQL condition')
    }
    return condition
}

export function summonerMatches(name: string, tagLine: null | string): SQL {
    const nameMatch = matches(summoners.gameName, name)
    return tagLine
        ? requireCondition(
              and(
                  nameMatch,
                  sql`${summoners.tagLine} ILIKE ${prefixPattern(tagLine)}`
              )
          )
        : nameMatch
}
