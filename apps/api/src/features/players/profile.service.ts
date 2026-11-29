import type { PlayerProfile } from '@prosbase/shared/player'

import {
    db,
    leagues,
    players,
    summoners,
    teamLeagues,
    teams,
} from '@prosbase/db'
import { and, eq, sql } from 'drizzle-orm'

import { playerSlugIs } from '../../domain/player-slug.ts'
import { findStreamByPlayerSlug } from '../streams/streams.service.ts'
import { playerNotFound, visiblePlayerCondition } from './visibility.ts'

export async function findPlayerMetaBySlug(slug: string) {
    const [row] = await db
        .select({
            hasSummoners: sql<boolean>`exists (select 1 from ${summoners} where ${summoners.playerId} = ${players.id})`,
            photo: players.photo,
            realName: players.realName,
            role: players.role,
            rosterName: players.rosterName,
            slug: players.slug,
            teamName: teams.name,
        })
        .from(players)
        .leftJoin(teams, eq(players.teamId, teams.id))
        .where(and(playerSlugIs(slug), visiblePlayerCondition()))
        .limit(1)

    return row ?? null
}

export async function getPlayerBySlug(
    slug: string
): Promise<PlayerProfile<Date>> {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
        with: {
            nationalities: true,
            socialLinks: true,
            team: true,
        },
    })

    if (!player) throw playerNotFound()

    const [summonerList, leagueData, stream] = await Promise.all([
        db
            .select({
                gameName: summoners.gameName,
                id: summoners.id,
                leaguePoints: summoners.leaguePoints,
                losses: summoners.losses,
                profileIcon: summoners.profileIcon,
                rank: summoners.rank,
                region: summoners.region,
                tagLine: summoners.tagLine,
                wins: summoners.wins,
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
        leagues: leagueData,
        nationalities: player.nationalities.map(n => ({
            code: n.countryCode,
        })),
        stream,
        summoners: summonerList.map(s => ({
            ...s,
            region: { code: s.region, name: s.region },
        })),
    }
}
