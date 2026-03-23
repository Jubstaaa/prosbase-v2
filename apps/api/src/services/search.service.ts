import { db } from '@prosbase/db'
import { players, teams, playerNationalities } from '@prosbase/db'
import { eq, ilike, or, inArray } from 'drizzle-orm'

export async function search(query: string, limit = 10) {
    const pattern = `%${query}%`

    const [playerResults, teamResults] = await Promise.all([
        db.query.players.findMany({
            where: ilike(players.rosterName, pattern),
            limit,
            with: {
                team: true,
                nationalities: true,
            },
        }),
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

    const mappedPlayers = playerResults.map(p => ({
        ...p,
        nationalities: (p.nationalities ?? []).map(n => ({ code: n.countryCode })),
    }))

    return {
        players: mappedPlayers,
        teams: teamResults,
    }
}
