import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Card, Spinner } from '@heroui/react'
import { map } from 'lodash-es'
import { api } from '@/lib/api.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'

export function LeaguesPage() {
    const { data: leagues, isLoading, isError } = useQuery({
        queryKey: ['leagues-all'],
        queryFn: () => api.leagues(),
    })

    return (
        <div className="flex flex-col gap-8">
            <div className="flex items-center justify-between px-2">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-black italic text-white uppercase tracking-tighter">Global Leagues</h1>
                    <p className="text-[10px] font-bold text-pb-white/30 uppercase tracking-[0.2em] italic">Official League of Legends Pro Circuits</p>
                </div>
            </div>

            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {map(leagues, (league: any) => (
                    <Link key={league.id} to={`/leagues/${league.slug}`}>
                        <Card className="bg-pb-graymid border border-white/[0.02] p-8 flex flex-col items-center justify-center gap-6 group hover:border-brand-500/50 transition-all rounded-[32px] shadow-2xl hover:scale-[1.05] relative overflow-hidden h-64">
                            <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:opacity-10 transition-opacity">
                                <Icon type="leagues" className="w-48 h-48" />
                            </div>
                            <div className="w-24 h-24 relative z-10">
                                {league.logo ? (
                                    <img src={league.logo} className="w-full h-full object-contain drop-shadow-[0_0_15px_rgba(255,255,255,0.2)] group-hover:scale-110 transition-transform duration-500" alt={league.name} />
                                ) : (
                                    <Icon type="leagues" className="w-full h-full opacity-20" />
                                )}
                            </div>
                            <div className="flex flex-col items-center gap-1 z-10 text-center">
                                <span className="text-lg font-black text-white uppercase italic tracking-tighter group-hover:text-brand-500 transition-colors leading-none">{league.name}</span>
                                <span className="text-[10px] font-bold text-white/30 uppercase tracking-[0.3em]">{league.region?.name || 'International'}</span>
                            </div>
                        </Card>
                    </Link>
                ))}

                {(!leagues || leagues.length === 0) && !isLoading && (
                    <div className="col-span-full py-20 text-center bg-pb-graymid rounded-[32px] border border-white/5 italic font-black uppercase text-white/10 text-2xl tracking-tighter">
                        No leagues found
                    </div>
                )}
            </div>
        </div>
    )
}
