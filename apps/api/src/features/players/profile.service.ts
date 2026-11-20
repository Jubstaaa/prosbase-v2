import { db, leagues, players, summoners, teamLeagues, teams } from '@prosbase/db'
import { and, eq, sql } from 'drizzle-orm'
import type { PlayerProfile } from '@prosbase/shared'
import { playerSlugIs } from '../../lib/player-slug.ts'
import { findStreamByPlayerSlug } from '../streams/streams.service.ts'
import { visiblePlayerCondition, playerNotFound } from './visibility.ts'

// What the SSR meta templates read, in one query: the full profile below costs five and
// runs for every unknown single-segment path a bot probes.
export async function findPlayerMetaBySlug(slug: string) {
    const [row] = await db
        .select({
            slug: players.slug,
            rosterName: players.rosterName,
            realName: players.realName,
            teamName: teams.name,
            role: players.role,
            photo: players.photo,
            hasSummoners: sql<boolean>`exists (select 1 from ${summoners} where ${summoners.playerId} = ${players.id})`,
        })
        .from(players)
        .leftJoin(teams, eq(players.teamId, teams.id))
        .where(and(playerSlugIs(slug), visiblePlayerCondition()))
        .limit(1)

    return row ?? null
}

export async function getPlayerBySlug(slug: string): Promise<PlayerProfile<Date>> {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
        with: {
            team: true,
            nationalities: true,
            socialLinks: true,
        },
    })

    if (!player) throw playerNotFound()

    const [summonerList, leagueData, stream] = await Promise.all([
        db
            .select({
                id: summoners.id,
                gameName: summoners.gameName,
                tagLine: summoners.tagLine,
                region: summoners.region,
                rank: summoners.rank,
                leaguePoints: summoners.leaguePoints,
                wins: summoners.wins,
                losses: summoners.losses,
                profileIcon: summoners.profileIcon,
            })
            .from(summoners)
            .where(eq(summoners.playerId, player.id)),
        player.teamId
            ? db
                  .select({
                      id: leagues.id,
                      name: leagues.name,
                      slug: leagues.slug,
                  })
                  .from(teamLeagues)
                  .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
                  .where(eq(teamLeagues.teamId, player.teamId))
            : Promise.resolve([]),
        findStreamByPlayerSlug(player.slug),
    ])

    return {
        ...player,
        nationalities: (player.nationalities ?? []).map((n) => ({ code: n.countryCode })),
        leagues: leagueData,
        summoners: summonerList.map((s) => ({
            ...s,
            region: { code: s.region, name: s.region },
        })),
        stream,
    }
}
