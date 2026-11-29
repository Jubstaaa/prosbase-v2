import { useMemo } from 'react'

import type { ApiResult } from '@/lib/api.ts'

import { CDN_URL } from '@/lib/images.ts'

import type { Champions, PlayerCard } from './overlay-types.ts'

import { PlayerRow } from './player-row.tsx'

const TEAM_SIDES = {
    blue: {
        bar: 'bg-[#1061FF]',
        border: 'border-r border-r-[#212121]',
        color: 'text-[#1061FF]',
        label: 'BLUE',
    },
    red: {
        bar: 'bg-[#CD3E3E]',
        border: 'border-l border-l-[#212121]',
        color: 'text-[#CD3E3E]',
        label: 'RED',
    },
} as const

type LiveGame = NonNullable<ApiResult<'liveGame'>>

export function LiveGameView({
    champions,
    game,
}: {
    champions: Champions
    game: Omit<LiveGame, 'participants'> & {
        participants?: LiveGame['participants'] | undefined
    }
}) {
    const { blueTeam, redTeam } = useMemo(() => {
        if (!game.participants) return { blueTeam: [], redTeam: [] }
        return {
            blueTeam: game.participants
                .filter(p => p.teamId === 100)
                .map(toOverlayPlayer),
            redTeam: game.participants
                .filter(p => p.teamId === 200)
                .map(toOverlayPlayer),
        }
    }, [game])

    const platform = (game.platformId || 'EUW')
        .replace(/\d+$/, '')
        .toUpperCase()

    return (
        <div
            className="w-full h-screen flex flex-col justify-end text-[#fafafa] overflow-hidden"
            style={{
                background: 'transparent',
                fontFamily: "'Public Sans', sans-serif",
                lineHeight: 1,
            }}>
            <div className="flex w-full h-[246px] border-y-4 border-[#8236E1] rounded-t-lg">
                <div className="w-[240px] bg-[#121212] rounded-tl-lg flex items-center justify-center border-r border-r-[#212121]">
                    <img
                        alt=""
                        className="w-40 h-auto object-contain"
                        src={`${CDN_URL}/web/Logo.svg`}
                    />
                </div>
                <TeamColumn
                    champions={champions}
                    players={blueTeam}
                    side="blue"
                />
                <div className="w-[695px] flex flex-col relative">
                    <div className="h-[26px] flex justify-center items-center gap-1 text-xs bg-[#121212] border-b border-b-[#212121] text-[#fafafa]/80">
                        Games are being played on{' '}
                        <span className="text-[#A560FB] font-semibold">
                            {platform}
                        </span>{' '}
                        server.
                    </div>
                    <div
                        className="h-[224px]"
                        style={{
                            borderBottom: '0',
                            borderLeft: '26px solid #121212',
                            borderRight: '17px solid #121212',
                            borderTop: '16px solid #121212',
                        }}
                    />
                    <div className="w-1/2 h-1 bg-[#1061FF] absolute top-full left-0" />
                    <div className="w-1/2 h-1 bg-[#CD3E3E] absolute top-full right-0" />
                </div>
                <TeamColumn
                    champions={champions}
                    players={redTeam}
                    side="red"
                />
                <div className="w-[233px] flex flex-col border-l border-l-[#212121]">
                    <div className="w-full h-[17px] bg-[#121212] rounded-tr-lg" />
                    <div
                        className="h-[233px]"
                        style={{
                            borderBottom: '10px solid #121212',
                            borderLeft: '15px solid #121212',
                            borderRight: '12px solid #121212',
                            borderTop: '10px solid #121212',
                        }}
                    />
                </div>
            </div>
        </div>
    )
}

function nationalitiesOf(
    player:
        null | undefined | { nationalities?: undefined | { code: string }[] }
) {
    return player?.nationalities?.map(n => n.code) ?? []
}

function nationalitiesOf(
    player:
        null | undefined | { nationalities?: undefined | { code: string }[] }
) {
    return player?.nationalities?.map(n => n.code) ?? []
}

function summonerFields(p: LiveGame['participants'][number]) {
    return {
        gameName: p.summoner?.gameName || p.riotId?.split('#')[0] || '',
        leaguePoints: p.summoner?.leaguePoints ?? 0,
        rank: p.summoner?.rank || 'UNRANKED',
        tagLine: p.summoner?.tagLine || '',
    }
}

function TeamColumn({
    champions,
    players,
    side,
}: {
    champions: Champions
    players: (PlayerCard & { isKnown: boolean })[]
    side: keyof typeof TEAM_SIDES
}) {
    const { bar, border, color, label } = TEAM_SIDES[side]
    const known = players.filter(p => p.isKnown)
    return (
        <div
            className={`flex flex-col w-[374px] gap-1.5 bg-[#121212] relative p-3 ${border} overflow-hidden`}>
            {known.length > 0 ? (
                known.map((p, i) => (
                    <PlayerRow champions={champions} key={i} player={p} />
                ))
            ) : (
                <div className="h-full flex items-center justify-center text-center">
                    <div className="w-[164px] text-sm">
                        There aren't any known players on the <br />
                        <span className={`${color} font-bold`}>
                            {label} Team.
                        </span>
                    </div>
                </div>
            )}
            <div className={`w-full h-1 ${bar} absolute top-full left-0`} />
        </div>
    )
}

function TeamColumn({
    champions,
    players,
    side,
}: {
    champions: Champions
    players: (PlayerCard & { isKnown: boolean })[]
    side: keyof typeof TEAM_SIDES
}) {
    const { bar, border, color, label } = TEAM_SIDES[side]
    const known = players.filter(p => p.isKnown)
    return (
        <div
            className={`flex flex-col w-[374px] gap-1.5 bg-[#121212] relative p-3 ${border} overflow-hidden`}>
            {known.length > 0 ? (
                known.map((p, i) => (
                    <PlayerRow champions={champions} key={i} player={p} />
                ))
            ) : (
                <div className="h-full flex items-center justify-center text-center">
                    <div className="w-[164px] text-sm">
                        There aren't any known players on the <br />
                        <span className={`${color} font-bold`}>
                            {label} Team.
                        </span>
                    </div>
                </div>
            )}
            <div className={`w-full h-1 ${bar} absolute top-full left-0`} />
        </div>
    )
}

function toOverlayPlayer(p: LiveGame['participants'][number]) {
    return {
        ...summonerFields(p),
        championId: p.championId,
        isKnown: !!p.player,
        nationalities: nationalitiesOf(p.player),
        photo: p.player?.photo || null,
        rosterName: p.player?.rosterName || p.summoner?.gameName || 'Unknown',
    }
}

function toOverlayPlayer(p: LiveGame['participants'][number]) {
    return {
        championId: p.championId,
        gameName: p.summoner?.gameName || p.riotId?.split('#')[0] || '',
        isKnown: !!p.player,
        leaguePoints: p.summoner?.leaguePoints ?? 0,
        nationalities: nationalitiesOf(p.player),
        photo: p.player?.photo || null,
        rank: p.summoner?.rank || 'UNRANKED',
        rosterName: p.player?.rosterName || p.summoner?.gameName || 'Unknown',
        tagLine: p.summoner?.tagLine || '',
    }
}
