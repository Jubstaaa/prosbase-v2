import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Button, Form, TextField, Label, Input, FieldError, Autocomplete, ListBox } from '@heroui/react'
import { find } from 'lodash-es'

import { api } from '@/lib/api.ts'
import { fetchRunes, fetchChampions } from '@/lib/ddragon.ts'
import { Icon } from '@/components/icons.tsx'
import { MatchScoreboard } from '@/components/match-scoreboard.tsx'

import { SUMMONER_REGIONS } from '@prosbase/types'

import type { ScoreboardTeam } from '@/components/match-scoreboard.types.ts'

export function LiveGamePage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const gameName = searchParams.get('game_name')
    const tagLine = searchParams.get('tag_line')
    const region = searchParams.get('region')

    const { data: runes } = useQuery({
        queryKey: ['ddragon-runes'],
        queryFn: fetchRunes,
        staleTime: Infinity,
    })

    const { data: champions } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    if (!gameName || !tagLine || !region) {
        return <LiveGameForm regions={[...SUMMONER_REGIONS]} onSearch={(data) => setSearchParams(data)} />
    }

    return (
        <LiveGameDetail
            gameName={gameName}
            tagLine={tagLine}
            region={region}
            runes={runes ?? []}
            champions={champions ?? {}}
        />
    )
}

function LiveGameForm({ regions, onSearch }: { regions: any[], onSearch: (data: any) => void }) {
    const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        const data = Object.fromEntries(new FormData(e.currentTarget))
        if (data.game_name && data.tag_line && data.region) {
            onSearch(data)
        }
    }

    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] w-full max-w-2xl mx-auto gap-8 text-foreground px-4">
            <div className="text-center flex flex-col gap-2">
                <h1 className="text-4xl font-black italic text-white uppercase tracking-tighter leading-tight">Live Game <span className="text-brand-500">Check</span></h1>
                <p className="text-pb-white/40 font-bold uppercase tracking-widest text-xs">Verify active match status from official servers</p>
            </div>

            <Form validationBehavior="native" onSubmit={onSubmit} className="w-full flex flex-col gap-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                    <TextField isRequired name="game_name" className="flex flex-col gap-2">
                        <Label className="text-white/40 font-black uppercase text-[10px] tracking-widest px-1 italic">Game Name</Label>
                        <Input placeholder="Summoner Name" className="bg-pb-graymid border border-white/5 h-14 rounded-2xl px-4 font-bold text-white outline-none focus:border-brand-500/50 transition-all shadow-xl" />
                        <FieldError className="text-pb-red text-[10px] font-black uppercase italic mt-1 px-1" />
                    </TextField>

                    <TextField isRequired name="tag_line" className="flex flex-col gap-2">
                        <Label className="text-white/40 font-black uppercase text-[10px] tracking-widest px-1 italic">Tag Line</Label>
                        <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 font-bold z-10">#</span>
                            <Input placeholder="EUW" className="bg-pb-graymid border border-white/5 h-14 rounded-2xl pl-8 pr-4 font-bold text-white uppercase outline-none focus:border-brand-500/50 transition-all shadow-xl w-full" />
                        </div>
                        <FieldError className="text-pb-red text-[10px] font-black uppercase italic mt-1 px-1" />
                    </TextField>

                    <Autocomplete isRequired className="flex flex-col gap-2" name="region">
                        <Label className="text-white/40 font-black uppercase text-[10px] tracking-widest px-1 italic">Region</Label>
                        <Autocomplete.Trigger className="bg-pb-graymid border border-white/5 rounded-2xl h-14 px-4 flex items-center justify-between text-white font-bold shadow-xl">
                            <Autocomplete.Value className="text-white placeholder:text-white/20" />
                            <Autocomplete.Indicator />
                        </Autocomplete.Trigger>
                        <FieldError className="text-pb-red text-[10px] font-black uppercase italic mt-1 px-1" />
                        <Autocomplete.Popover className="bg-pb-graymid border border-white/5 rounded-2xl p-2 shadow-2xl">
                            <Autocomplete.Filter>
                                <ListBox className="flex flex-col gap-1">
                                    {regions.map((r) => (
                                        <ListBox.Item key={r.code} id={r.code} textValue={r.code} className="px-3 py-2 rounded-lg hover:bg-brand-500 cursor-pointer text-sm font-bold text-white transition-colors uppercase italic">{r.name}</ListBox.Item>
                                    ))}
                                </ListBox>
                            </Autocomplete.Filter>
                        </Autocomplete.Popover>
                    </Autocomplete>
                </div>
                <Button type="submit" className="w-full h-14 bg-brand-500 text-white font-black uppercase italic tracking-widest shadow-[0_0_30px_rgba(173,92,255,0.4)] rounded-2xl hover:scale-[1.02] active:scale-95 transition-all">Establish Connection</Button>
            </Form>
        </div>
    )
}

function LiveGameDetail({ gameName, tagLine, region, runes, champions }: {
    gameName: string
    tagLine: string
    region: string
    runes: any[]
    champions: Record<string, any>
}) {
    const { data: match, isLoading, isError } = useQuery({
        queryKey: ['live-game', gameName, tagLine, region],
        queryFn: () => api.liveGame(region, gameName, tagLine),
    })

    const [timer, setTime] = useState(0)

    useEffect(() => {
        if (match?.gameLength) {
            setTime(match.gameLength + 120)
            const interval = setInterval(() => setTime(t => t + 1), 1000)
            return () => clearInterval(interval)
        }
    }, [match?.gameLength])

    const teams = useMemo<ScoreboardTeam[]>(() => {
        if (!match?.participants) return []

        const getChampById = (key: number) => find(champions, (c) => Number(c.key) === key)

        const mapParticipants = (participants: any[]) =>
            participants.map((p: any) => {
                const champ = getChampById(p.championId)
                const summonerName = p.riotId || p.gameName || ''
                const isGhost = champ && (
                    summonerName.toLowerCase() === champ.name.toLowerCase() ||
                    summonerName.toLowerCase().startsWith('summoner')
                )
                const stats = p.leagueStats

                return {
                    championId: p.championId,
                    spell1Id: p.spell1Id ?? p.summoner1Id,
                    spell2Id: p.spell2Id ?? p.summoner2Id,
                    mainRuneId: p.perks?.perkIds?.[0] ?? p.runes?.perks?.[0],
                    subStyleId: p.perks?.perkSubStyle ?? p.runes?.subStyle,
                    gameName: summonerName,
                    role: p.player?.role,
                    isGhost,
                    pro: p.player ? {
                        name: p.player.name,
                        slug: p.player.slug,
                        role: p.player.role,
                    } : undefined,
                    rank: !isGhost && stats ? {
                        tier: stats.tier || 'UNRANKED',
                        division: stats.rank,
                        lp: stats.leaguePoints || 0,
                        wins: stats.wins || 0,
                        losses: stats.losses || 0,
                    } : undefined,
                }
            })

        const blueTeam = match.participants.filter((p: any) => p.teamId === 200)
        const redTeam = match.participants.filter((p: any) => p.teamId === 100)

        return [
            {
                teamId: 200,
                bans: match.bannedChampions?.filter((b: any) => b.teamId === 200),
                players: mapParticipants(blueTeam.length ? blueTeam : match.participants.slice(0, 5)),
            },
            {
                teamId: 100,
                bans: match.bannedChampions?.filter((b: any) => b.teamId === 100),
                players: mapParticipants(redTeam.length ? redTeam : match.participants.slice(5, 10)),
            },
        ]
    }, [match, champions])

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-40 gap-6 text-foreground">
                <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-black text-white/40 uppercase tracking-[0.4em] animate-pulse italic">
                    Synchronizing Game Data...
                </span>
            </div>
        )
    }

    if (isError || !match) {
        return (
            <div className="text-center py-40 bg-pb-graymid rounded-[40px] border border-white/5 font-black uppercase italic text-white/10 tracking-tighter text-3xl shadow-2xl">
                Summoner is not currently in battle
            </div>
        )
    }

    const minutes = Math.floor(timer / 60)
    const seconds = timer % 60

    return (
        <MatchScoreboard
            teams={teams}
            mode="live"
            champions={champions}
            runes={runes}
            header={
                <div className="bg-pb-graymid rounded-[32px] p-4 border border-white/[0.02] shadow-2xl">
                    <div className="bg-[#1a1a1a] rounded-2xl h-16 px-4 lg:px-6 flex items-center justify-between border border-white/5">
                        <div className="flex items-center gap-4 lg:gap-6">
                            <div className="bg-brand-500 px-4 lg:px-6 py-1.5 rounded-xl text-xs font-black text-white uppercase italic tracking-widest shadow-lg">
                                {region.toUpperCase()}
                            </div>
                            <div className="flex flex-col text-left">
                                <span className="text-sm font-black text-white uppercase tracking-tighter italic leading-none">Ranked Solo/Duo</span>
                                <span className="text-[10px] font-bold text-white/20 uppercase tracking-widest mt-1 hidden lg:inline">Summoners Rift • Classic</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 bg-pb-grayhover px-4 lg:px-5 py-2 rounded-xl border border-white/5 shadow-inner">
                            <Icon type="clock" className="w-5 h-5 text-brand-500" />
                            <span className="text-lg font-black text-white tabular-nums italic">
                                {minutes}:{seconds.toString().padStart(2, '0')}
                            </span>
                        </div>
                    </div>
                </div>
            }
        />
    )
}
