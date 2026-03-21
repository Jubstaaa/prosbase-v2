import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Card, Avatar } from '@heroui/react'
import { map, get } from 'lodash-es'
import { api } from '@/lib/api.ts'
import { getPlayerImage } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Flag } from '@/components/flag.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'

export function StreamsPage() {
    const { data: response, isLoading, isError } = useQuery({
        queryKey: ['streams'],
        queryFn: () => api.streams(),
    })

    const items = get(response, 'data', []) as any[]

    return (
        <div className="flex flex-col gap-8">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-black italic text-white uppercase tracking-tighter">Live Streams</h1>
                <span className="text-xs font-bold text-pb-white/40 uppercase tracking-widest">
                    {items.length} PLAYERS ONLINE
                </span>
            </div>

            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {map(items, (stream: any) => (
                    <StreamCard key={stream.id} stream={stream} />
                ))}

                {items.length === 0 && !isLoading && (
                    <div className="col-span-full bg-pb-graymid rounded-[20px] p-12 text-center border border-white/5">
                        <span className="text-pb-white/20 font-bold uppercase tracking-widest">No streams currently online</span>
                    </div>
                )}
            </div>
        </div>
    )
}

function StreamCard({ stream }: { stream: any }) {
    const player = stream.player
    const flagCode = player?.nationalities?.[0]?.code

    return (
        <Link to={`/player/${player?.slug}`}>
            <Card className="bg-pb-graymid border border-white/[0.02] shadow-none overflow-hidden rounded-[20px] hover:scale-[1.02] transition-all">
                <div className="flex h-14 pl-3 pr-4 justify-between items-center w-full bg-[#1a1a1a]/50">
                    <div className="flex items-center gap-2">
                        <Avatar className="bg-[#151515] w-8 h-8 rounded-lg">
                            {player?.photo ? (
                                <img src={getPlayerImage(player.photo)} className="w-full h-full object-cover" alt="" />
                            ) : (
                                <span className="text-[10px] font-black">{player?.rosterName?.substring(0, 2)}</span>
                            )}
                        </Avatar>
                        <div className="flex flex-col items-start">
                            <div className="flex items-center gap-1.5 text-[13px] font-black text-white uppercase tracking-tight">
                                <Flag code={flagCode} className="w-4 h-2.5" />
                                {player?.rosterName}
                            </div>
                            <span className="text-[10px] font-bold text-white/40 uppercase tracking-tighter">
                                {stream.username}
                            </span>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5 opacity-60">
                            <RoleIcon
                                role={player?.roleType}
                                width={12}
                                height={12}
                            />
                            <div className="bg-[#242424] px-1.5 py-0.5 rounded text-[9px] font-black text-white/70 border border-white/5 uppercase">
                                EUW
                            </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <div className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)] anim-pulse"></div>
                            <span className="text-xs font-black text-white/90 tabular-nums">
                                {stream.viewerCount > 0 ? formatViewerCount(stream.viewerCount) : ''}
                            </span>
                        </div>
                    </div>
                </div>
                
                <div className="aspect-video relative bg-[#101010]">
                    <img
                        src={`https://static-cdn.jtvnw.net/previews-ttv/live_user_${stream.username}-640x360.jpg`}
                        className="w-full h-full object-cover opacity-80"
                        alt={stream.username}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
                    <div className="absolute bottom-3 left-3">
                        <div className="bg-red-600 px-2 py-0.5 rounded text-[9px] font-black text-white uppercase tracking-widest shadow-lg">
                            LIVE
                        </div>
                    </div>
                </div>
            </Card>
        </Link>
    )
}

function formatViewerCount(n: number): string {
    if (n >= 1000) return `${(n / 1000).toFixed(1)}K`
    return n.toString()
}
