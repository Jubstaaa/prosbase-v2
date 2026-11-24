import { useMemo } from 'react'
import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useUrlParam, useUrlSearchText } from '@/lib/url-state.ts'
import { api } from '@/lib/api.ts'
import { getPlayerImage, getTeamLogo, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import { RoleIcon } from '@/components/role-icon.tsx'
import { RoleToggleGroup } from '@/components/role-toggle-group.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { SearchInput } from '@/components/search-input.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualGrid } from '@/components/virtual-grid.tsx'
import { LoadMore } from '@/components/load-more.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'
import { WomenLeagueToggle } from '@/components/women-league-toggle.tsx'
import { isRole, type PlayerListFilters } from '@prosbase/shared'
import { Skeleton } from '@heroui/react'

const GRID_COLUMNS = { default: 1, sm: 2, lg: 3 }

// Must match the headings in the API's meta templates: the crawler sees the server-rendered
// h1 and the reader sees this one, and a mismatch between them is a ranking liability.
const ROLE_LABELS: Record<string, string> = {
    top: 'Top Lane',
    jungle: 'Jungle',
    mid: 'Mid Lane',
    bot: 'Bot Lane',
    support: 'Support',
}

function prosQuery(filters: PlayerListFilters) {
    return infiniteQueryOptions({
        queryKey: ['players', 'list', filters],
        queryFn: ({ pageParam }) => api.players({ ...filters, cursor: pageParam, limit: 27 }),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.meta.nextCursor ?? undefined,
    })
}

export function ProsPage() {
    // /pros/:role is an indexable landing page, so the role lives in the URL rather than
    // in local state — that keeps the address, the heading and the list in agreement.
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

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isLoadingError, isFetchNextPageError, refetch } =
        useInfiniteQuery(prosQuery(filters))

    const players = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data])

    // The API answers 404 for an unknown role, so the page must agree rather than render an
    // empty list under a heading for a role that does not exist.
    if (role && !isRole(role)) return <NotFoundPage />
    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <>
            <SearchInput label="Search players" placeholder="Search Player" value={search.text} onChange={search.setText} />
            <RoleToggleGroup
                value={role && isRole(role) ? role : null}
                onChange={(next) => navigate({ pathname: next ? `/pros/${next}` : '/pros', search: searchParams.toString() })}
            />
            <WomenLeagueToggle active={womenOnly} onClick={() => setWomen(womenOnly ? null : 'true')} />
        </>
    )

    return (
        <PageContent
            title={role ? `Professional ${ROLE_LABELS[role]} Players` : 'Pros'}
            subtitle={
                role
                    ? `Professional League of Legends players who play ${ROLE_LABELS[role]?.toLowerCase()}`
                    : 'Professional League of Legends players'
            }
            filters={filterContent}
        >
            {isLoading && players.length === 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {Array.from({ length: 9 }).map((_, i) => (
                        <Skeleton key={i} animationType="pulse" className="h-[88px] bg-pb-graymid rounded-xl" />
                    ))}
                </div>
            )}

            {players.length > 0 && (
                <VirtualGrid
                    items={players}
                    columns={GRID_COLUMNS}
                    estimateRowSize={100}
                    gap={12}
                    renderItem={(player) => (
                        <Link
                            to={`/player/${player.slug}`}
                            className="flex bg-pb-graymid rounded-xl overflow-hidden border border-white/5 hover:border-white/10 transition-colors h-[88px]"
                        >
                            <img
                                referrerPolicy="no-referrer"
                                src={getPlayerImage(player.photo)}
                                className="object-cover object-top bg-[#151515] w-[88px] h-[88px] flex-shrink-0"
                                alt={player.rosterName ?? ''}
                            />
                            <div className="flex-1 min-w-0 flex flex-col">
                                <div className="flex px-3 py-2.5 items-center gap-2 border-b border-white/5 min-w-0">
                                    <span className="text-sm font-bold truncate flex-1 min-w-0">{player.rosterName}</span>
                                    <RoleIcon role={player.role} className="h-5 w-5 flex-shrink-0 fill-brand-500" />
                                </div>
                                <div className="flex px-3 py-2 items-center gap-1.5 min-w-0 flex-1">
                                    {player.team ? (
                                        <>
                                            {player.team.logo && (
                                                <img
                                                    referrerPolicy="no-referrer"
                                                    src={getTeamLogo(player.team.logo, SMALL_IMAGE_WIDTH)}
                                                    className="w-4 h-4 object-contain flex-shrink-0"
                                                    alt={player.team.name}
                                                />
                                            )}
                                            <span className="text-xs text-white/60 truncate min-w-0">{player.team.name}</span>
                                        </>
                                    ) : (
                                        <span className="text-xs text-white/50">Free Agent</span>
                                    )}
                                </div>
                            </div>
                        </Link>
                    )}
                />
            )}

            {players.length === 0 && !isLoading && <EmptyState message="No players found" icon="pros" />}

            <LoadMore
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                failed={isFetchNextPageError}
                onClick={() => void fetchNextPage()}
            />
        </PageContent>
    )
}
