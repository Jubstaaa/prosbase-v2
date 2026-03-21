import { db } from '@prosbase/db'
import { players, teams, summoners } from '@prosbase/db'
import { ilike, or } from 'drizzle-orm'

export async function search(query: string, limit = 10) {
    const pattern = `%${query}%`

    const [playerResults, teamResults] = await Promise.all([
        db
            .select({
                id: players.id,
                rosterName: players.rosterName,
                slug: players.slug,
                photo: players.photo,
                role: players.role,
            })
            .from(players)
            .where(ilike(players.rosterName, pattern))
            .limit(limit),
        db
            .select({
                id: teams.id,
                name: teams.name,
                slug: teams.slug,
                logo: teams.logo,
            })
            .from(teams)
            .where(or(ilike(teams.name, pattern), ilike(teams.shortName, pattern)))
            .limit(limit),
    ])

    return {
        players: playerResults,
        teams: teamResults,
    }
}
