import { Skeleton } from '@heroui/react'
import { isRole, type PlayerListFilters, type Role } from '@prosbase/shared'
import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { LoadMore } from '@/components/load-more.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { RoleToggleGroup } from '@/components/role-toggle-group.tsx'
import { SearchInput } from '@/components/search-input.tsx'
import { VirtualGrid } from '@/components/virtual-grid.tsx'
import { WomenLeagueToggle } from '@/components/women-league-toggle.tsx'
import { api } from '@/lib/api.ts'
import { getPlayerImage, getTeamLogo } from '@/lib/images.ts'
import { useUrlParam, useUrlSearchText } from '@/lib/url-state.ts'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

const GRID_COLUMNS = { default: 1, lg: 3, sm: 2 }

const ROLE_LABELS = {
    bot: 'Bot Lane',
    jungle: 'Jungle',
    mid: 'Mid Lane',
    support: 'Support',
    top: 'Top Lane',
} as const satisfies Record<Role, string>

export function ProsPage() {
    const { role: roleParam } = useParams()
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const role = roleParam ? roleParam.toLowerCase() : null
    const search = useUrlSearchText('search', 700)
    const [women, setWomen] = useUrlParam('women')
    const womenOnly = women === 'true'

    const filters: PlayerListFilters = {}
    if (role) filters.role = role
    if (search.committed) filters.search = search.committed
    if (womenOnly) filters.women = true

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isFetchNextPageError,
        isLoading,
        isLoadingError,
        refetch,
    } = useInfiniteQuery(prosQuery(filters))

    const players = useMemo(
        () => data?.pages.flatMap(page => page.data) ?? [],
        [data]
    )

    if (role && !isRole(role)) return <NotFoundPage />
    const roleName = role && isRole(role) ? ROLE_LABELS[role] : null
    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <>
            <SearchInput
                label="Search players"
                onChange={search.setText}
                placeholder="Search Player"
                value={search.text}
            />
            <RoleToggleGroup
                onChange={next => {
                    void navigate({
                        pathname: next ? `/pros/${next}` : '/pros',
                        search: searchParams.toString(),
                    })
                }}
                value={role && isRole(role) ? role : null}
            />
            <WomenLeagueToggle
                active={womenOnly}
                onClick={() => {
                    setWomen(womenOnly ? null : 'true')
                }}
            />
        </>
    )

    return (
        <PageContent
            filters={filterContent}
            subtitle={
                role
                    ? `Professional League of Legends players who play ${roleName?.toLowerCase()}`
                    : 'Professional League of Legends players'
            }
            title={role ? `Professional ${roleName} Players` : 'Pros'}>
            {isLoading && players.length === 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {Array.from({ length: 9 }).map((_, i) => (
                        <Skeleton
                            animationType="pulse"
                            className="h-[88px] bg-pb-graymid rounded-xl"
                            key={i}
                        />
                    ))}
                </div>
            )}

            {players.length > 0 && (
                <VirtualGrid
                    columns={GRID_COLUMNS}
                    estimateRowSize={100}
                    gap={12}
                    items={players}
                    renderItem={player => (
                        <Link
                            className="flex bg-pb-graymid rounded-xl overflow-hidden border border-white/5 hover:border-white/10 transition-colors h-[88px]"
                            to={`/player/${player.slug}`}>
                            <img
                                alt={player.rosterName ?? ''}
                                className="object-cover object-top bg-[#151515] w-[88px] h-[88px] flex-shrink-0"
                                referrerPolicy="no-referrer"
                                src={getPlayerImage(player.photo)}
                            />
                            <div className="flex-1 min-w-0 flex flex-col">
                                <div className="flex px-3 py-2.5 items-center gap-2 border-b border-white/5 min-w-0">
                                    <span className="text-sm font-bold truncate flex-1 min-w-0">
                                        {player.rosterName}
                                    </span>
                                    <RoleIcon
                                        className="h-5 w-5 flex-shrink-0 fill-brand-500"
                                        role={player.role}
                                    />
                                </div>
                                <div className="flex px-3 py-2 items-center gap-1.5 min-w-0 flex-1">
                                    {player.team ? (
                                        <>
                                            {player.team.logo && (
                                                <img
                                                    alt={player.team.name}
                                                    className="w-4 h-4 object-contain flex-shrink-0"
                                                    referrerPolicy="no-referrer"
                                                    src={getTeamLogo(
                                                        player.team.logo
                                                    )}
                                                />
                                            )}
                                            <span className="text-xs text-white/60 truncate min-w-0">
                                                {player.team.name}
                                            </span>
                                        </>
                                    ) : (
                                        <span className="text-xs text-white/50">
                                            Free Agent
                                        </span>
                                    )}
                                </div>
                            </div>
                        </Link>
                    )}
                />
            )}

            {players.length === 0 && !isLoading && (
                <EmptyState icon="pros" message="No players found" />
            )}

            <LoadMore
                failed={isFetchNextPageError}
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
            />
        </PageContent>
    )
}

function prosQuery(filters: PlayerListFilters) {
    /* eslint-disable perfectionist/sort-objects */
    return infiniteQueryOptions({
        queryFn: ({ pageParam }) =>
            api.players({
                ...filters,
                ...(pageParam === undefined ? {} : { cursor: pageParam }),
                limit: 27,
            }),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: lastPage => lastPage.meta.nextCursor ?? undefined,
        queryKey: ['players', 'list', filters],
    })
    /* eslint-enable perfectionist/sort-objects */
}
