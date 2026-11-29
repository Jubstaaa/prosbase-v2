import type { ApiResult } from '@/lib/api.ts'

import type { ScoreboardTeam } from './match-scoreboard.types.ts'

import { ownedItems } from './owned-items.ts'

type DetailPlayer = DetailTeam['players'][number]
type DetailTeam = NonNullable<ApiResult<'probuildDetail'>['teams']>[number]

export function buildScoreboardTeams(
    data: ApiResult<'probuildDetail'> | undefined
): ScoreboardTeam[] {
    if (!data?.teams) return []
    const durationSeconds =
        data.gameDurationMinutes != null
            ? data.gameDurationMinutes * 60 + (data.gameDurationSeconds ?? 0)
            : undefined
    return data.teams.map(team => ({
        bans: toBans(team.objectives),
        durationSeconds,
        objectives: toObjectives(team.objectives),
        players: team.players.map(toScoreboardPlayer),
        teamId: team.teamId,
        win: team.win,
    }))
}

function playerLoadout(p: DetailPlayer) {
    return {
        items: ownedItems([
            p.item0,
            p.item1,
            p.item2,
            p.item3,
            p.item4,
            p.item5,
        ]),
        mainRuneId: p.primaryPerk1 ?? undefined,
        roleBoundItem: p.roleBoundItem ?? undefined,
        spell1Id: p.summoner1Id ?? 0,
        spell2Id: p.summoner2Id ?? 0,
        subStyleId: p.subStyle ?? undefined,
        wardItem: p.item6 ?? undefined,
    }
}

function playerTotals(p: DetailPlayer) {
    return {
        champLevel: p.champLevel ?? undefined,
        cs:
            (p.totalMinionsKilled ?? 0) +
            (p.totalAllyJungleMinionsKilled ?? 0) +
            (p.totalEnemyJungleMinionsKilled ?? 0),
        damage: p.totalDamageDealtToChampions ?? undefined,
        goldEarned: p.goldEarned ?? undefined,
        visionScore: p.visionScore ?? undefined,
    }
}

function toBans(objectives: DetailTeam['objectives']) {
    return [
        objectives?.ban1,
        objectives?.ban2,
        objectives?.ban3,
        objectives?.ban4,
        objectives?.ban5,
    ]
        .filter((id): id is number => id != null && id > 0)
        .map(id => ({ championId: id }))
}

function toObjectives(objectives: DetailTeam['objectives']) {
    if (!objectives) return undefined
    return {
        baronKills: objectives.baronKills,
        dragonKills: objectives.dragonKills,
        inhibitorKills: objectives.inhibitorKills,
        riftHeraldKills: objectives.riftHeraldKills,
        towerKills: objectives.towerKills,
        voidMonsterKills: objectives.voidMonsterKills,
    }
}

function toPro(p: DetailPlayer) {
    if (!p.rosterName) return undefined
    return {
        name: p.rosterName,
        photo: p.playerPhoto,
        role: p.teamPosition ?? '',
        slug: p.playerSlug ?? '',
    }
}

function toScoreboardPlayer(p: DetailPlayer) {
    return {
        ...playerTotals(p),
        ...playerLoadout(p),
        championId: p.championId ?? 0,
        gameName: p.gameName ?? '',
        isGhost: !p.gameName,
        kda: {
            assists: p.assists ?? 0,
            deaths: p.deaths ?? 0,
            kills: p.kills ?? 0,
        },
        pro: toPro(p),
        role: p.teamPosition ?? undefined,
        tagLine: p.tagLine,
    }
}
