import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Accordion, AccordionItem, Card, Spinner, Button } from '@heroui/react'
import { map } from 'lodash-es'
import { api } from '@/lib/api.ts'
import { getTeamLogo } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'

export function TeamsPage() {
    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
    } = useInfiniteQuery({
        queryKey: ['teams-by-league'],
        queryFn: ({ pageParam = 1 }) => api.leagues({ page: String(pageParam), limit: '20' }),
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const meta = lastPage.meta
            return meta?.hasNextPage ? meta.page + 1 : undefined
        },
    })

    const leagues = useMemo(() => 
        data?.pages.flatMap(page => page.data) ?? [], 
    [data])

    const meta = data?.pages[data.pages.length - 1]?.meta

    return (
        <div className="flex flex-col gap-8 text-foreground">
            <div className="flex items-center justify-between px-2">
                <div className="flex flex-col gap-1 text-left">
                    <h1 className="text-2xl font-black italic text-white uppercase tracking-tighter">Teams & Leagues</h1>
                    <p className="text-[10px] font-bold text-pb-white/30 uppercase tracking-[0.2em] italic">Professional Global eSports Teams</p>
                </div>
                {meta && (
                    <span className="text-xs font-bold text-pb-white/40 uppercase tracking-widest">
                        {meta.total} LEAGUES
                    </span>
                )}
            </div>

            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            <div className="flex flex-col gap-4">
                {leagues.length > 0 && (
                    <Accordion 
                        variant="splitted"
                        className="px-0"
                        itemClasses={{
                            base: "bg-pb-graymid border border-white/[0.02] shadow-2xl rounded-[24px] mb-4 group overflow-hidden",
                            title: "text-lg font-black text-white uppercase italic tracking-tighter",
                            subtitle: "text-[10px] font-bold text-white/30 uppercase tracking-widest",
                            content: "p-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4",
                            trigger: "px-6 py-4",
                        }}
                    >
                        {leagues.map((league: any) => (
                            <AccordionItem
                                key={league.id}
                                aria-label={league.name}
                                title={league.name}
                                subtitle={`${league.regionCode || 'Global'} Region`}
                                startContent={
                                    <div className="bg-pb-graydark p-3 rounded-2xl border border-white/5 shadow-inner group-hover:border-brand-500/30 transition-colors">
                                        {league.logo ? (
                                            <img src={getTeamLogo(league.logo)} className="w-10 h-10 object-contain" alt="" />
                                        ) : (
                                            <Icon type="leagues" className="w-10 h-10 opacity-20" />
                                        )}
                                    </div>
                                }
                            >
                                {league.teams && league.teams.map((team: any) => (
                                    <Link key={team.id} to={`/teams/${team.slug}`}>
                                        <Card className="bg-pb-graydark border border-white/5 p-4 flex flex-col items-center justify-center gap-3 group/team hover:border-brand-500/50 transition-all rounded-2xl shadow-xl hover:scale-[1.05] h-full">
                                            <div className="w-16 h-16 relative flex items-center justify-center">
                                                {team.logo ? (
                                                    <img src={getTeamLogo(team.logo)} className="w-full h-full object-contain drop-shadow-2xl" alt="" />
                                                ) : (
                                                    <Icon type="teams" className="w-full h-full opacity-10" />
                                                )}
                                            </div>
                                            <span className="text-xs font-black text-white uppercase tracking-tight text-center group-hover/team:text-brand-500 transition-colors line-clamp-1">{team.name}</span>
                                        </Card>
                                    </Link>
                                ))}
                                {(!league.teams || league.teams.length === 0) && (
                                    <div className="col-span-full py-10 text-center opacity-20 italic font-bold uppercase text-[10px] tracking-widest">No active teams found</div>
                                )}
                            </AccordionItem>
                        ))}
                    </Accordion>
                )}
            </div>

            <div className="flex flex-col items-center gap-6 mt-4 mb-20">
                {(isFetchingNextPage) && (
                    <div className="flex flex-col items-center gap-3">
                        <Spinner color="primary" />
                        <span className="text-[10px] font-black text-white/20 uppercase tracking-widest animate-pulse italic">Loading Leagues...</span>
                    </div>
                )}

                {hasNextPage && !isFetchingNextPage && (
                    <Button
                        onPress={() => fetchNextPage()}
                        className="bg-pb-graymid border border-white/5 text-white font-black uppercase italic tracking-[0.2em] px-16 h-14 rounded-[24px] hover:bg-brand-500 hover:border-brand-500 transition-all shadow-2xl hover:scale-105"
                    >
                        Load More Leagues
                    </Button>
                )}
            </div>
        </div>
    )
}
