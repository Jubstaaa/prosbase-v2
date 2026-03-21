import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Table, Avatar, Button, Spinner, Autocomplete, ListBox, SearchField } from '@heroui/react'
import { useDebounce } from 'use-debounce'
import ReactCountryFlag from 'react-country-flag'
import { api } from '@/lib/api.ts'
import { cn, getPlayerImage, getRankImage, getTeamLogo } from '@/lib/utils.ts'
import { RoleIcon } from '@/components/role-icon.tsx'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'
import { SUMMONER_REGIONS } from '@prosbase/types'

const ROLES = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"]

export function LeaderboardPage() {
    const [region, setRegion] = useState<string>('EUW')
    const [role, setRole] = useState<string | null>(null)
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 500)

    const filters = useMemo(() => ({
        region,
        role,
        search: debouncedSearch,
    }), [region, role, debouncedSearch])

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
    } = useInfiniteQuery({
        queryKey: ['leaderboard', filters],
        queryFn: ({ pageParam = 0 }) => api.leaderboard({ 
            ...filters, 
            offset: String(pageParam), 
            limit: '50' 
        }),
        initialPageParam: 0,
        getNextPageParam: (lastPage, allPages) => {
            const currentTotal = allPages.length * 50
            return currentTotal < (lastPage?.total || 0) ? currentTotal : undefined
        },
    })

    const items = useMemo(() => data?.pages.flatMap(page => page.data) ?? [], [data])

    return (
        <div className="flex flex-col gap-8 text-foreground">
            <div className="flex flex-col gap-1 px-2 text-left">
                <h1 className="text-2xl font-black italic text-white uppercase tracking-tighter">Global Leaderboard</h1>
                <p className="text-[10px] font-bold text-pb-white/30 uppercase tracking-[0.2em] italic">Top professional players across all regions</p>
            </div>

            <div className="flex flex-wrap items-center gap-4 px-2">
                {/* Official HeroUI v3 Autocomplete Implementation */}
                <div className="w-[200px]">
                    <Autocomplete 
                        defaultSelectedKey="EUW"
                        onSelectionChange={(key) => {
                            if (key) setRegion(key.toString())
                        }}
                    >
                        <Autocomplete.Trigger className="bg-pb-graydark border border-white/5 rounded-xl h-10 px-4 flex items-center justify-between text-white font-black italic text-xs uppercase shadow-inner cursor-pointer hover:border-brand-500/50 transition-colors">
                            <Autocomplete.Value />
                            <Autocomplete.Indicator />
                        </Autocomplete.Trigger>
                        
                        <Autocomplete.Popover className="bg-pb-graymid border border-white/5 rounded-2xl p-2 shadow-2xl">
                            <Autocomplete.Filter>
                                {/* SearchField is required by HeroUI for filtering inside the popover */}
                                <SearchField className="mb-2">
                                    <SearchField.Group className="bg-pb-graydark rounded-lg px-3 py-2 flex items-center border border-white/5">
                                        <SearchField.SearchIcon className="w-3 h-3 text-white/50 mr-2" />
                                        <SearchField.Input placeholder="Search region..." className="bg-transparent border-none outline-none text-xs text-white placeholder-white/30 w-full" />
                                    </SearchField.Group>
                                </SearchField>
                                
                                <ListBox items={SUMMONER_REGIONS} className="flex flex-col gap-1 max-h-[200px] overflow-y-auto">
                                    {(item) => (
                                        <ListBox.Item 
                                            id={item.code} 
                                            textValue={item.name}
                                            className="px-4 py-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer text-xs font-bold text-white uppercase italic data-[selected=true]:bg-brand-500 data-[selected=true]:text-white"
                                        >
                                            {item.name}
                                        </ListBox.Item>
                                    )}
                                </ListBox>
                            </Autocomplete.Filter>
                        </Autocomplete.Popover>
                    </Autocomplete>
                </div>

                <div className="flex bg-pb-graymid p-1 rounded-xl border border-white/5">
                    {ROLES.map((r) => (
                        <Button
                            key={r}
                            isIconOnly
                            className={cn(
                                "w-10 h-10 min-w-0 bg-transparent rounded-lg transition-all",
                                role === r ? "bg-brand-500 text-white shadow-lg" : "text-white/20 hover:text-white"
                            )}
                            onPress={() => setRole(role === r ? null : r)}
                        >
                            <RoleIcon role={r} width={16} height={16} />
                        </Button>
                    ))}
                </div>
            </div>

            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            <Table 
                aria-label="Leaderboard"
                className="bg-pb-graymid/50 rounded-[24px] border border-white/[0.02]"
                removeWrapper
            >
                <Table.Header>
                    <Table.Column className="bg-transparent text-[10px] font-black text-white/20 uppercase tracking-widest italic py-6">Rank</Table.Column>
                    <Table.Column className="bg-transparent text-[10px] font-black text-white/20 uppercase tracking-widest italic py-6">Player</Table.Column>
                    <Table.Column className="bg-transparent text-[10px] font-black text-white/20 uppercase tracking-widest italic py-6">Rating</Table.Column>
                    <Table.Column className="bg-transparent text-[10px] font-black text-white/20 uppercase tracking-widest italic py-6 text-right">Winrate</Table.Column>
                </Table.Header>
                <Table.Body emptyContent="No players found in this region">
                    {items.map((row: any, i: number) => (
                        <Table.Row key={i} className="border-b border-white/[0.02] hover:bg-white/[0.02] transition-colors group cursor-pointer">
                            <Table.Cell>
                                <span className="text-sm font-black text-white/40 italic">#{i + 1}</span>
                            </Table.Cell>
                            <Table.Cell>
                                <div className="flex items-center gap-4 py-2">
                                    <Avatar src={getPlayerImage(row.player?.photo)} className="w-10 h-10 rounded-xl border border-white/5 grayscale group-hover:grayscale-0 transition-all shadow-lg" />
                                    <div className="flex flex-col gap-0.5">
                                        <div className="flex items-center gap-2">
                                            {row.player?.nationalities?.[0]?.code && <ReactCountryFlag countryCode={row.player.nationalities[0].code} svg className="rounded-[2px] opacity-60" />}
                                            <span className="text-sm font-black text-white uppercase italic tracking-tight group-hover:text-brand-500 transition-colors">{row.player?.rosterName}</span>
                                        </div>
                                        <div className="flex items-center gap-2 opacity-40">
                                            {row.player?.team?.logo && <img src={getTeamLogo(row.player.team.logo)} className="w-3 h-3 object-contain" alt="" />}
                                            <span className="text-[9px] font-bold uppercase tracking-widest">{row.player?.team?.name || 'Free Agent'}</span>
                                        </div>
                                    </div>
                                </div>
                            </Table.Cell>
                            <Table.Cell>
                                <div className="flex items-center gap-3">
                                    <img src={getRankImage(row.rank)} className="w-8 h-8 object-contain drop-shadow-lg" alt="" />
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-black text-white uppercase italic leading-none">{row.rank}</span>
                                        <span className="text-[11px] font-black text-brand-500 italic mt-1">{row.leaguePoints} LP</span>
                                    </div>
                                </div>
                            </Table.Cell>
                            <Table.Cell className="text-right">
                                <div className="flex flex-col items-end">
                                    <span className="text-xs font-black text-white italic">{row.wins + row.losses > 0 ? Math.round((row.wins / (row.wins + row.losses)) * 100) : 0}%</span>
                                    <span className="text-[9px] font-bold text-white/20 uppercase tracking-widest">{row.wins}W {row.losses}L</span>
                                </div>
                            </Table.Cell>
                        </Table.Row>
                    ))}
                </Table.Body>
            </Table>

            {hasNextPage && (
                <div className="flex justify-center py-10">
                    <Button 
                        isLoading={isFetchingNextPage}
                        onPress={() => fetchNextPage()}
                        className="bg-pb-graymid border border-white/5 text-white font-black uppercase italic tracking-[0.2em] px-12 h-14 rounded-2xl hover:bg-brand-500 transition-all"
                    >
                        Load More
                    </Button>
                </div>
            )}
        </div>
    )
}
