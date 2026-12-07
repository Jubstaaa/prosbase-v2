import type {
    SearchChampionResult,
    SearchLeagueResult,
    SearchPlayerResult,
    SearchResults,
    SearchSummonerResult,
    SearchTeamResult,
} from '@prosbase/shared/api'

import type { DdragonImages } from '@/lib/lol/ddragon.ts'

import { roleLabel } from '@/lib/format.ts'
import { getPlayerImage, getTeamLogo } from '@/lib/images.ts'

export type CommandPaletteGroup =
    'champions' | 'leagues' | 'players' | 'summoners' | 'teams'

export interface CommandPaletteItem {
    fallbackIcon: 'champions' | 'ghosts' | 'leagues' | 'pros' | 'teams'
    group: CommandPaletteGroup
    hint: null | string
    id: string
    image: null | string
    label: string
    to: string
}

export interface CommandPaletteSection {
    group: CommandPaletteGroup
    items: CommandPaletteItem[]
    title: string
}

const GROUP_TITLES: Record<CommandPaletteGroup, string> = {
    champions: 'Champions',
    leagues: 'Leagues',
    players: 'Players',
    summoners: 'Riot IDs',
    teams: 'Teams',
}

export function buildCommandPaletteSections(
    results: SearchResults,
    ddragon: DdragonImages
): CommandPaletteSection[] {
    const sections: CommandPaletteSection[] = [
        {
            group: 'players',
            items: results.players.map(playerItem),
            title: GROUP_TITLES.players,
        },
        {
            group: 'teams',
            items: results.teams.map(teamItem),
            title: GROUP_TITLES.teams,
        },
        {
            group: 'leagues',
            items: results.leagues.map(leagueItem),
            title: GROUP_TITLES.leagues,
        },
        {
            group: 'summoners',
            items: results.summoners.map(summoner =>
                summonerItem(summoner, ddragon)
            ),
            title: GROUP_TITLES.summoners,
        },
        {
            group: 'champions',
            items: results.champions.map(champion =>
                championItem(champion, ddragon)
            ),
            title: GROUP_TITLES.champions,
        },
    ]

    return sections.filter(section => section.items.length > 0)
}

function championItem(
    champion: SearchChampionResult,
    ddragon: DdragonImages
): CommandPaletteItem {
    return {
        fallbackIcon: 'champions',
        group: 'champions',
        hint: champion.title,
        id: `champion-${champion.id}`,
        image: ddragon.champion(`${champion.id}.png`),
        label: champion.name,
        to: `/champions/${champion.id}`,
    }
}

function leagueItem(league: SearchLeagueResult): CommandPaletteItem {
    return {
        fallbackIcon: 'leagues',
        group: 'leagues',
        hint: league.shortName,
        id: `league-${league.id}`,
        image: null,
        label: league.name,
        to: `/leagues/${league.slug}`,
    }
}

function playerItem(player: SearchPlayerResult): CommandPaletteItem {
    return {
        fallbackIcon: 'pros',
        group: 'players',
        hint:
            player.team?.name ?? (player.role ? roleLabel(player.role) : null),
        id: `player-${player.id}`,
        image: getPlayerImage(player.photo),
        label: player.rosterName || player.realName || 'Unknown',
        to: `/player/${player.slug}`,
    }
}

function summonerItem(
    summoner: SearchSummonerResult,
    ddragon: DdragonImages
): CommandPaletteItem {
    const riotId = `${summoner.gameName}#${summoner.tagLine}`
    return {
        fallbackIcon: 'ghosts',
        group: 'summoners',
        hint: summoner.previousName
            ? `formerly ${summoner.previousName} · ${summoner.region}`
            : (summoner.player?.rosterName ??
              [summoner.rank, summoner.region].filter(Boolean).join(' · ')),
        id: `summoner-${summoner.id}`,
        image: summoner.profileIcon
            ? ddragon.profileIcon(summoner.profileIcon)
            : null,
        label: riotId,
        to: summoner.player
            ? `/player/${summoner.player.slug}`
            : `/create-profile?ghost_name=${encodeURIComponent(riotId)}`,
    }
}

function teamItem(team: SearchTeamResult): CommandPaletteItem {
    return {
        fallbackIcon: 'teams',
        group: 'teams',
        hint: team.shortName,
        id: `team-${team.id}`,
        image: team.logo ? getTeamLogo(team.logo) : null,
        label: team.name,
        to: `/teams/${team.slug}`,
    }
}
