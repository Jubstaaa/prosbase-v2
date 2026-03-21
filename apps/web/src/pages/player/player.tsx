import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Spinner, Button } from '@heroui/react'
import { map, get, sortBy } from 'lodash-es'
import { api } from '@/lib/api.ts'
import { cn, formatRank } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Flag } from '@/components/flag.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { Icon } from '@/components/icons.tsx'

export function PlayerPage() {
    const { slug } = useParams()
    const { data: player, isLoading, isError } = useQuery({
        queryKey: ['player', slug],
        queryFn: () => api.player(slug!),
        enabled: !!slug,
    })

    if (isLoading) return <Loading />
    if (isError || !player) return <ErrorMessage />

    return (
        <div className="flex flex-col gap-6">
            {/* Player Header - Replicating old project */}
            <PlayerHeader player={player} />

            <div className="grid grid-cols-12 gap-6">
                {/* Left Side: Overview & Stats */}
                <div className="col-span-12 lg:col-span-7 flex flex-col gap-6">
                    <PlayerOverview player={player} />
                </div>

                {/* Right Side: Summoners or other info */}
                <div className="col-span-12 lg:col-span-5 flex flex-col gap-6">
                    <div className="bg-pb-graymid rounded-[32px] p-6 border border-white/[0.02]">
                        <h3 className="text-xs font-black text-white/30 uppercase tracking-[0.2em] mb-4 italic">Summoner Accounts</h3>
                        <div className="flex flex-col gap-2">
                            {map(player.summoners, (s: any) => (
                                <div key={s.id} className="bg-[#212121] rounded-2xl p-4 flex items-center justify-between border border-white/5">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-full bg-pb-graydark flex items-center justify-center border border-white/5">
                                            <span className="text-[10px] font-black text-brand-500 uppercase">{s.region?.code}</span>
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-sm font-black text-white uppercase tracking-tight">{s.gameName}</span>
                                            <span className="text-[10px] font-bold text-white/30 uppercase">#{s.tagLine}</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-col items-end">
                                        <span className="text-xs font-black text-[#65e2f3] italic uppercase tracking-tighter">{formatRank(s.rank)}</span>
                                        <span className="text-[10px] font-bold text-white/50">{s.leaguePoints} LP</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

function PlayerHeader({ player }: { player: any }) {
    const handleCopy = () => {
        navigator.clipboard.writeText(`prosbase.com/${player.slug}`)
    }

    return (
        <div className="grid grid-cols-12 gap-6 items-center text-white w-full bg-pb-graymid rounded-[32px] overflow-hidden border border-white/[0.02]">
            <div className="flex flex-col sm:flex-row col-span-12 lg:col-span-8 gap-6 p-4 lg:p-0 lg:pr-8">
                {/* Photo with Gradient */}
                <div className="relative w-full sm:w-[264px] h-56 shrink-0 bg-[#151515] lg:bg-transparent">
                    {player.photo ? (
                        <img
                            className="z-10 w-full h-full object-contain"
                            src={player.photo}
                            alt={player.rosterName}
                        />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center opacity-10">
                            <Icon type="ghost" className="w-32 h-32" />
                        </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-pb-graymid via-transparent to-transparent pointer-events-none" />
                </div>

                <div className="flex flex-col justify-center gap-4 items-start py-4 lg:py-8">
                    <div className="flex gap-2 items-center text-[10px] font-black text-white/40 uppercase tracking-[0.2em] italic">
                        <div className="w-4 h-4 rounded-sm bg-brand-500/20 flex items-center justify-center">
                            <div className="w-1.5 h-1.5 rounded-full bg-brand-500" />
                        </div>
                        League of Legends
                    </div>
                    
                    <div className="flex flex-col items-start gap-2">
                        <div className="flex items-center gap-3">
                            <Flag code={player.nationalities?.[0]?.code} className="w-8 h-5" />
                            <h1 className="text-2xl lg:text-4xl font-black italic text-white uppercase tracking-tighter">
                                {player.rosterName}
                            </h1>
                            <RoleIcon role={player.roleType} width={20} height={20} className="opacity-70" />
                            <button 
                                onClick={handleCopy}
                                className="flex items-center bg-white/5 border border-white/5 h-8 px-3 rounded-xl gap-3 group transition-colors hover:border-brand-500/30 cursor-pointer"
                            >
                                <span className="text-[10px] font-black text-white/40 uppercase tracking-tight group-hover:text-brand-500 transition-colors">prosbase.com/{player.slug}</span>
                                <Icon type="search" className="w-3 h-3 text-white/20 group-hover:text-brand-500" />
                            </button>
                        </div>
                        {player.realName && (
                            <span className="text-sm font-bold text-white/40 uppercase tracking-widest ml-1">
                                {player.realName}
                            </span>
                        )}
                    </div>

                    {/* Team Info */}
                    {player.team && (
                        <div className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-xl border border-white/5">
                            {player.team.logo && <img src={player.team.logo} className="w-5 h-5 object-contain" alt="" />}
                            <span className="text-xs font-black text-white/80 uppercase tracking-tight italic">
                                Playing for <span className="text-brand-500">{player.team.name}</span>
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {/* League Info - Right Side Desktop */}
            <div className="hidden lg:flex col-span-4 justify-end items-center gap-4 p-8 h-full bg-white/[0.01]">
                {player.team?.leagues?.[0] && (
                    <div className="flex flex-col items-center gap-3 bg-white/5 p-6 rounded-[24px] border border-white/5 aspect-square w-32 justify-center">
                        {player.team.leagues[0].logo && (
                            <img src={player.team.leagues[0].logo} className="w-12 h-12 object-contain" alt="" />
                        )}
                        <div className="text-center">
                            <p className="text-[8px] font-black text-white/20 uppercase tracking-[0.2em]">League</p>
                            <p className="text-[10px] font-black text-white uppercase truncate max-w-full">
                                {player.team.leagues[0].name}
                            </p>
                        </div>
                    </div>
                )}
                {player.team && (
                    <div className="flex flex-col items-center gap-3 bg-white/5 p-6 rounded-[24px] border border-white/5 aspect-square w-32 justify-center">
                        {player.team.logo && (
                            <img src={player.team.logo} className="w-12 h-12 object-contain" alt="" />
                        )}
                        <div className="text-center">
                            <p className="text-[8px] font-black text-white/20 uppercase tracking-[0.2em]">Team</p>
                            <p className="text-[10px] font-black text-white uppercase truncate max-w-full">
                                {player.team.name}
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}

function PlayerOverview({ player }: { player: any }) {
    const topSummoner = sortBy(player.summoners, 'leaguePoints').reverse()[0]

    return (
        <div className="bg-pb-graymid rounded-[32px] border border-white/[0.02] flex flex-col overflow-hidden">
            <div className="p-6 border-b border-white/5 flex items-center justify-between bg-white/[0.01]">
                <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-pb-graydark border border-white/10 p-1">
                        <div className="w-full h-full bg-[#1a1a1a] rounded-xl flex items-center justify-center overflow-hidden">
                            <Icon type="leaderboard" className="w-8 h-8 text-brand-500 opacity-20" />
                        </div>
                    </div>
                    <div className="flex flex-col">
                        <h2 className="text-xl font-black italic text-white uppercase tracking-tighter">Season Stats</h2>
                        <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Year 2024 - Split 2</span>
                    </div>
                </div>
                <Button isIconOnly className="bg-white/5 border border-white/10 h-10 w-10 min-w-0 rounded-xl">
                    <Icon type="search" className="w-4 h-4 text-white/50" />
                </Button>
            </div>

            <div className="p-8 grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="flex flex-col gap-1">
                    <span className="text-[9px] font-black text-white/20 uppercase tracking-[0.3em]">Current Rank</span>
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-black italic text-[#65e2f3] uppercase tracking-tighter">
                            {formatRank(topSummoner?.rank).split(' ')[0]}
                        </span>
                        <span className="text-sm font-black text-white/80 italic">{topSummoner?.leaguePoints} LP</span>
                    </div>
                </div>
                <div className="flex flex-col gap-1">
                    <span className="text-[9px] font-black text-white/20 uppercase tracking-[0.3em]">Win Rate</span>
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-black italic text-pb-green uppercase tracking-tighter">
                            58.4%
                        </span>
                        <span className="text-xs font-bold text-white/40">120-84</span>
                    </div>
                </div>
                <div className="flex flex-col gap-1">
                    <span className="text-[9px] font-black text-white/20 uppercase tracking-[0.3em]">Position</span>
                    <div className="flex items-center gap-2 h-8">
                        <RoleIcon role={player.roleType} width={24} height={24} className="text-white" />
                        <span className="text-sm font-black text-white uppercase tracking-tight italic">
                            {player.roleType}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    )
}
