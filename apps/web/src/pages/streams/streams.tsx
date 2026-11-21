import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useDebounce } from 'use-debounce'
import { Play } from 'lucide-react'
import { streamQueries } from './streams.queries.ts'
import { getPlayerImage } from '@/lib/images.ts'
import { twitchEmbedUrl, twitchPreviewUrl } from '@/lib/twitch.ts'
import { Flag } from '@/components/flag.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualGrid } from '@/components/virtual-grid.tsx'
import { LoadMore } from '@/components/load-more.tsx'
import type { LiveStream } from '@prosbase/shared'
import { SearchField, Skeleton } from '@heroui/react'

const GRID_COLUMNS = { default: 1, md: 2, lg: 3 }

export function StreamsPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 700)

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isLoadingError, isFetchNextPageError, refetch } =
        useInfiniteQuery(streamQueries.list(debouncedSearch))

    const streams = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data])

    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <SearchField aria-label="Search streams" value={search} onChange={setSearch} className="flex-1">
            <SearchField.Group className="h-10 w-full rounded-xl border-white/5 bg-pb-graydark shadow-none transition-colors focus-within:border-brand-500/50 focus-within:ring-0 data-[hovered=true]:bg-pb-graydark">
                <SearchField.Input placeholder="Search Stream" className="px-4 text-sm text-white placeholder:text-white/50" />
            </SearchField.Group>
        </SearchField>
    )

    return (
        <PageContent title="Streams" subtitle="Live streams from professional players" filters={filterContent}>
            {isLoading && streams.length === 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} animationType="pulse" className="bg-pb-graymid rounded-xl border border-white/5 overflow-hidden">
                            <div className="h-12" />
                            <div className="aspect-video bg-white/5" />
                        </Skeleton>
                    ))}
                </div>
            )}

            {streams.length > 0 && (
                <VirtualGrid
                    items={streams}
                    columns={GRID_COLUMNS}
                    estimateRowSize={260}
                    gap={12}
                    renderItem={(stream) => <StreamCard stream={stream} />}
                />
            )}

            {streams.length === 0 && !isLoading && <EmptyState message="No streams currently online" icon="streams" />}

            <LoadMore
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                failed={isFetchNextPageError}
                onClick={() => void fetchNextPage()}
            />
        </PageContent>
    )
}

function StreamCard({ stream }: { stream: LiveStream }) {
    const player = stream.player
    const flagCode = player.nationalities[0]?.code
    const [isPlaying, setIsPlaying] = useState(false)
    const previewUrl = twitchPreviewUrl(stream.username)
    const embedUrl = twitchEmbedUrl(stream.username)

    return (
        <div className="flex flex-col rounded-xl bg-pb-graymid border border-white/5 overflow-hidden hover:border-white/10 transition-colors">
            <Link to={`/player/${player.slug}`} className="flex h-12 px-3 justify-between items-center min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="bg-[#151515] w-7 h-7 rounded-full overflow-hidden flex-shrink-0">
                        <img
                            referrerPolicy="no-referrer"
                            src={getPlayerImage(player.photo)}
                            className="w-full h-full object-cover"
                            alt=""
                        />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1 text-[13px] font-bold min-w-0">
                            <Flag code={flagCode} className="!w-4 !h-3 object-cover rounded-sm flex-shrink-0" />
                            <span className="truncate">{player.rosterName}</span>
                        </div>
                        <span className="text-2xs text-white/50 truncate">{stream.username}</span>
                    </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                    <RoleIcon role={player.role} className="w-3.5 h-3.5 flex-shrink-0" />
                    <div className="flex items-center gap-1 text-xs font-bold">
                        <div className="w-2 h-2 rounded-full bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]" />
                        {stream.viewerCount > 0 && <span className="text-2xs tabular-nums text-white/60">{stream.viewerCount}</span>}
                    </div>
                </div>
            </Link>

            {isPlaying ? (
                <iframe src={embedUrl} className="aspect-video w-full" allowFullScreen />
            ) : (
                <button type="button" onClick={() => setIsPlaying(true)} className="group relative block w-full text-left">
                    <img referrerPolicy="no-referrer" src={previewUrl} className="aspect-video object-cover w-full" alt="Stream Preview" />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/55 text-white transition-transform group-hover:scale-105">
                            <Play className="ml-1 h-6 w-6 fill-current" />
                        </div>
                    </div>
                </button>
            )}
        </div>
    )
}
