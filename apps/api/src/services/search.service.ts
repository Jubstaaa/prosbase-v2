import { db } from '@prosbase/db'
import { players, teams, playerNationalities } from '@prosbase/db'
import { and, eq, ilike, or, isNull } from 'drizzle-orm'

export async function search(query: string, limit = 10) {
    const pattern = `%${query}%`

    const [playerResults, teamResults] = await Promise.all([
        db.query.players.findMany({
            where: and(
                ilike(players.rosterName, pattern),
                eq(players.isRetired, false),
                isNull(players.deathdate),
            ),
            limit,
            with: {
                team: {
                    where: eq(teams.isDisbanded, false),
                },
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
            .where(and(
                or(ilike(teams.name, pattern), ilike(teams.shortName, pattern)),
                eq(teams.isDisbanded, false),
            ))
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
