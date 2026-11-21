import { players, summoners } from '@prosbase/db'
import { and, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm'
import { prefixPattern } from './like-pattern.ts'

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
export function matches(column: SQLWrapper, query: string) {
    return or(sql`${column} ILIKE ${prefixPattern(query)}`, sql`${column} % ${query}`)
}

// relevance() as one number, for ranking rows that come from different columns: an exact hit
// outranks any prefix hit, which outranks any similarity score (at most 1).
export function relevanceScore(column: SQLWrapper, query: string): SQL {
    const value = sql`coalesce(${column}, '')`
    return sql`((lower(${value}) = lower(${query}))::int * 2 + (${value} ILIKE ${prefixPattern(query)})::int + similarity(${value}, ${query}))`
}

// Exact hit first, then prefix hits, then fuzzy by similarity score.
export function relevance(column: SQLWrapper, query: string) {
    return [
        sql`(lower(${column}) = lower(${query})) desc`,
        sql`(${column} ILIKE ${prefixPattern(query)}) desc`,
        sql`similarity(${column}, ${query}) desc`,
    ]
}

// Players are found by roster name, real name, or their exact slug ("ham-1" picks one
// of several Hams). The global search and every list filter (lib/search-filters.ts) use these.
export function playerMatches(query: string) {
    return or(sql`${players.slug} = lower(${query})`, matches(players.rosterName, query), matches(players.realName, query))!
}

// An account by Riot ID: the game name like any other name, the tag (when one was typed)
// by prefix, since tags are short codes ("KR1") that trigram similarity cannot rank.
export function summonerMatches(name: string, tagLine: string | null): SQL {
    const nameMatch = matches(summoners.gameName, name)!
    return tagLine ? and(nameMatch, sql`${summoners.tagLine} ILIKE ${prefixPattern(tagLine)}`)! : nameMatch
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
