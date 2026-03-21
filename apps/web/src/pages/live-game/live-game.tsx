import { useState, useEffect, useMemo } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Button, Spinner, Form, TextField, Label, Input, FieldError, Autocomplete, ListBox } from '@heroui/react'
import { find } from 'lodash-es'
import { api } from '@/lib/api.ts'
import { cn, roleLabel, getRankImage, winRate } from '@/lib/utils.ts'
import { getRuneIcon, getChampionIcon, summonerSpellIcon, getLatestVersion, fetchRunes, getPerkIcon, fetchChampions } from '@/lib/ddragon.ts'
import { Icon } from '@/components/icons.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'

import { SUMMONER_REGIONS } from '@prosbase/types'

export function LiveGamePage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const gameName = searchParams.get('game_name')
    const tagLine = searchParams.get('tag_line')
    const region = searchParams.get('region')

    const { data: version } = useQuery({
        queryKey: ['ddragon-version'],
        queryFn: getLatestVersion,
        staleTime: Infinity,
    })

    const { data: runes } = useQuery({
        queryKey: ['ddragon-runes', version],
        queryFn: fetchRunes,
        enabled: !!version,
        staleTime: Infinity,
    })

    const { data: champions } = useQuery({
        queryKey: ['ddragon-champions', version],
        queryFn: fetchChampions,
        enabled: !!version,
        staleTime: Infinity,
    })

    if (!gameName || !tagLine || !region) {
        return <LiveGameForm regions={SUMMONER_REGIONS} onSearch={(data) => setSearchParams(data)} />
    }

    return <LiveGameDetail gameName={gameName} tagLine={tagLine} region={region} version={version ?? '14.6.1'} runes={runes ?? []} champions={champions ?? {}} />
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

function LiveGameDetail({ gameName, tagLine, region, version, runes, champions }: { gameName: string, tagLine: string, region: string, version: string, runes: any[], champions: Record<string, any> }) {
    const { data: match, isLoading, isError } = useQuery({
        queryKey: ['live-game', gameName, tagLine, region],
        queryFn: () => (api as any).liveCheck(gameName, tagLine, region),
    })

    const [timer, setTime] = useState(0)

    useEffect(() => {
        if (match?.gameLength) {
            setTime(match.gameLength + 120)
            const interval = setInterval(() => setTime(t => t + 1), 1000)
            return () => clearInterval(interval)
        }
    }, [match?.gameLength])

    if (isLoading) return <div className="flex flex-col items-center justify-center py-40 gap-6 text-foreground"><Spinner /><span className="text-xs font-black text-white/40 uppercase tracking-[0.4em] animate-pulse italic">Synchronizing Game Data...</span></div>
    if (isError || !match) return <div className="text-center py-40 bg-pb-graymid rounded-[40px] border border-white/5 font-black uppercase italic text-white/10 tracking-tighter text-3xl shadow-2xl">Summoner is not currently in battle</div>

    const minutes = Math.floor(timer / 60)
    const seconds = timer % 60

    const getChampById = (key: number) => find(champions, (c) => Number(c.key) === key)

    return (
        <div className="flex flex-col gap-8 text-foreground">
            {/* Header */}
            <div className="bg-pb-graymid rounded-[32px] p-4 border border-white/[0.02] shadow-2xl">
                <div className="bg-[#1a1a1a] rounded-2xl h-16 px-6 flex items-center justify-between border border-white/5">
                    <div className="flex items-center gap-6">
                        <div className="bg-brand-500 px-6 py-1.5 rounded-xl text-xs font-black text-white uppercase italic tracking-widest shadow-lg">
                            {region.toUpperCase()}
                        </div>
                        <div className="flex flex-col text-left">
                            <span className="text-sm font-black text-white uppercase tracking-tighter italic leading-none">Ranked Solo/Duo</span>
                            <span className="text-[10px] font-bold text-white/20 uppercase tracking-widest mt-1">Summoners Rift • Classic</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-3 bg-pb-grayhover px-5 py-2 rounded-xl border border-white/5 shadow-inner">
                        <Icon type="clock" className="w-5 h-5 text-brand-500" />
                        <span className="text-lg font-black text-white tabular-nums italic">{minutes}:{seconds.toString().padStart(2, '0')}</span>
                    </div>
                </div>
            </div>

            <div className="flex flex-col gap-10">
                <TeamTable teamId={200} participants={match.participants.slice(0, 5)} banned={match.bannedChampions} version={version} runes={runes} getChampById={getChampById} />
                <TeamTable teamId={100} participants={match.participants.slice(5, 10)} banned={match.bannedChampions} version={version} runes={runes} getChampById={getChampById} />
            </div>
        </div>
    )
}

function TeamTable({ teamId, participants, banned, version, runes, getChampById }: { teamId: number, participants: any[], banned: any[], version: string, runes: any[], getChampById: (key: number) => any }) {
    const isBlue = teamId === 200

    return (
        <div className="bg-pb-graymid rounded-[40px] overflow-hidden border border-white/[0.02] shadow-2xl relative text-foreground">
            <div className={cn(
                "h-14 px-8 flex items-center justify-between",
                isBlue ? "bg-pb-blue/5 border-b border-pb-blue/10" : "bg-pb-red/5 border-b border-pb-red/10"
            )}>
                <div className="flex items-center gap-6">
                    <div className={cn(
                        "px-4 py-1 rounded-lg text-[11px] font-black text-white uppercase tracking-[0.2em] italic shadow-lg",
                        isBlue ? "bg-pb-blue" : "bg-pb-red"
                    )}>
                        {isBlue ? 'Blue' : 'Red'} Team
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-black text-white/20 uppercase tracking-widest mr-2 italic">Bans:</span>
                        {banned && banned.filter((b: any) => b.championId > 0 && b.teamId === teamId).map((b: any, i: number) => {
                            const champ = getChampById(b.championId)
                            return (
                                <div key={i} className="w-7 h-7 rounded-lg border border-white/5 overflow-hidden grayscale opacity-40 hover:opacity-100 transition-all cursor-help shadow-md">
                                    {champ ? <img src={getChampionIcon(champ.id, version)} className="w-full h-full object-cover" alt="" /> : <div className="w-full h-full bg-white/5" />}
                                </div>
                            )
                        })}
                    </div>
                </div>
            </div>

            <table className="w-full text-left">
                <thead className="bg-black/10">
                    <tr className="text-[10px] font-black text-white/20 uppercase tracking-[0.3em] italic">
                        <th className="px-8 py-4">Summoner</th>
                        <th className="px-8 py-4">ELO Rating</th>
                        <th className="px-8 py-4">Win Rate</th>
                        <th className="px-8 py-4">Runes</th>
                    </tr>
                </thead>
                <tbody>
                    {participants.map((p: any, i: number) => {
                        const champ = getChampById(p.championId)
                        const stats = p.leagueStats

                        const mainRune = getPerkIcon(p.runes?.perks?.[0], runes)
                        const subStyle = getPerkIcon(p.runes?.subStyle, runes)

                        const summonerName = p.riotId || p.gameName || ''
                        const isGhostMode = champ && (summonerName.toLowerCase() === champ.name.toLowerCase() || summonerName.toLowerCase().startsWith('summoner'))

                        const rankImage = isGhostMode ? null : getRankImage(stats?.tier || 'UNRANKED')
                        const wr = isGhostMode ? null : winRate(stats?.wins || 0, stats?.losses || 0)

                        return (
                            <tr key={i} className="border-b border-white/[0.02] last:border-none hover:bg-white/[0.02] transition-all group">
                                <td className="px-8 py-5">
                                    <div className="flex items-center gap-4">
                                        <div className="flex items-center gap-2">
                                            <div className="flex flex-col gap-1 shrink-0">
                                                <div className="w-5 h-5 rounded bg-black/40 border border-white/5 overflow-hidden shadow-inner">
                                                    <img src={summonerSpellIcon(p.summoner1Id, version)} className="w-full h-full object-cover" alt="" />
                                                </div>
                                                <div className="w-5 h-5 rounded bg-black/40 border border-white/5 overflow-hidden shadow-inner">
                                                    <img src={summonerSpellIcon(p.summoner2Id, version)} className="w-full h-full object-cover" alt="" />
                                                </div>
                                            </div>
                                            <div className="relative shrink-0">
                                                <div className="w-12 h-12 rounded-xl overflow-hidden border border-white/10 shadow-lg group-hover:scale-105 transition-transform">
                                                    {champ ? <img src={getChampionIcon(champ.id, version)} className="w-full h-full object-cover" alt="" /> : <div className="w-full h-full bg-white/5" />}
                                                </div>
                                                {p.player?.role && (
                                                    <div className="absolute -bottom-1 -right-1 bg-[#1a1a1a] border border-white/10 rounded-md w-6 h-6 flex items-center justify-center shadow-xl z-20">
                                                        <RoleIcon role={p.player.role} width={12} height={12} className="text-brand-500" />
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex flex-col min-w-0 text-left">
                                            {p.player ? (
                                                <div className="flex flex-col">
                                                    <Link to={`/player/${p.player.slug}`} className="text-sm font-black text-brand-500 uppercase tracking-tight italic hover:underline truncate">{p.player.name}</Link>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-[10px] font-bold text-white uppercase truncate">{summonerName}</span>
                                                        <span className="text-[9px] font-black text-white/20 uppercase tracking-widest">({p.player.role})</span>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-black text-white uppercase tracking-tight italic truncate">{summonerName}</span>
                                                    {!isGhostMode && <Link to={`/create-profile?ghost_name=${encodeURIComponent(summonerName + "#" + (p.tagLine || 'EUW'))}`} className="text-[9px] font-black text-brand-500 uppercase tracking-widest hover:underline mt-0.5 whitespace-nowrap">Register on Prosbase</Link>}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </td>
                                <td className="px-8 py-5">
                                    {!isGhostMode ? (
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 flex items-center justify-center shrink-0 p-1 bg-black/20 rounded-full border border-white/5 shadow-inner">
                                                <img src={rankImage || ''} className="w-full h-full object-contain" alt="" />
                                            </div>
                                            <div className="flex flex-col text-left">
                                                <span className="text-xs font-black text-[#65e2f3] italic uppercase tracking-tighter leading-none">{stats?.tier || 'Unranked'} {stats?.rank}</span>
                                                <span className="text-[10px] font-bold text-white/30 uppercase mt-1">{stats?.leaguePoints || 0} LP</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-2 text-white/10 italic">
                                            <div className="w-4 h-[1px] bg-white/10" />
                                            <span className="text-[9px] font-black uppercase tracking-widest">Protected</span>
                                        </div>
                                    )}
                                </td>
                                <td className="px-8 py-5">
                                    {!isGhostMode ? (
                                        <div className="flex flex-col text-left">
                                            <span className={cn("text-xs font-black italic uppercase", parseInt(wr || '0') >= 50 ? "text-pb-green" : "text-pb-red")}>{wr} WR</span>
                                            <span className="text-[9px] font-bold text-white/20 uppercase tracking-widest mt-1">{stats?.wins || 0}W {stats?.losses || 0}L</span>
                                        </div>
                                    ) : (
                                        <div className="w-8 h-[1px] bg-white/10 ml-4" />
                                    )}
                                </td>
                                <td className="px-8 py-5">
                                    <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-full bg-black/30 border border-white/5 flex items-center justify-center p-1 shadow-inner overflow-hidden hover:scale-110 transition-transform cursor-help">
                                            {mainRune ? <img src={mainRune} className="w-full h-full object-contain" alt="" /> : <div className="w-4 h-4 bg-white/5 rounded-full" />}
                                        </div>
                                        <div className="w-6 h-6 rounded-full bg-black/30 border border-white/5 flex items-center justify-center p-1 shadow-inner opacity-60 overflow-hidden hover:opacity-100 transition-opacity cursor-help">
                                            {subStyle ? <img src={subStyle} className="w-full h-full object-contain" alt="" /> : <div className="w-3 h-3 bg-white/5 rounded-full" />}
                                        </div>
                                    </div>
                                </td>
                            </tr>
                        )
                    })}
                </tbody>
            </table>
        </div>
    )
}
