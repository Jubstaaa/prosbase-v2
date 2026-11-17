import { db, leagues, players, summoners, teams } from '@prosbase/db'
import { and, ilike, inArray, or, sql, type SQL } from 'drizzle-orm'
import { parseRiotId } from '../services/search.service.ts'

// One definition of "matches the search box" for every list filter, so the dashboard,
// leaderboard, pros, pentakills and ghosts pages all find the same things the global
// search does: a player by slug ("ham-1"), roster or real name, or any Riot ID they own.

export function summonerFilter(term: string): SQL {
    const { name, tagLine } = parseRiotId(term.trim())
    const conditions = [ilike(summoners.gameName, `%${name}%`)]
    if (tagLine) conditions.push(ilike(summoners.tagLine, `%${tagLine}%`))
    return and(...conditions)!
}

export function playerFilter(term: string): SQL {
    const { name } = parseRiotId(term.trim())
    return or(
        sql`${players.slug} = lower(${name})`,
        ilike(players.rosterName, `%${name}%`),
        ilike(players.realName, `%${name}%`),
        inArray(players.id, db.select({ id: summoners.playerId }).from(summoners).where(summonerFilter(term))),
    )!
}

export function teamFilter(term: string): SQL {
    const query = term.trim()
    return or(
        sql`${teams.slug} = lower(${query})`,
        ilike(teams.name, `%${query}%`),
        ilike(teams.shortName, `%${query}%`),
    )!
}

export function leagueFilter(term: string): SQL {
    const query = term.trim()
    return or(
        sql`${leagues.slug} = lower(${query})`,
        ilike(leagues.name, `%${query}%`),
        ilike(leagues.shortName, `%${query}%`),
    )!
}
