import type { LiveStream } from '@prosbase/shared/player'

import { Skeleton } from '@heroui/react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { SearchInput } from '@/components/filters/search-input.tsx'
import { RoleIcon } from '@/components/icons/role-icon.tsx'
import { EmptyState } from '@/components/ui/empty-state.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { Flag } from '@/components/ui/flag.tsx'
import { LoadMore } from '@/components/ui/load-more.tsx'
import { PageContent } from '@/components/ui/page-content.tsx'
import { VirtualGrid } from '@/components/ui/virtual-grid.tsx'
import { getPlayerImage } from '@/lib/images.ts'
import { twitchEmbedUrl, twitchPreviewUrl } from '@/lib/links/twitch.ts'
import { useUrlSearchText } from '@/lib/url-state.ts'

import { streamQueries } from './streams.queries.ts'

const GRID_COLUMNS = { default: 1, lg: 3, md: 2 }

export function StreamsPage() {
    const search = useUrlSearchText('search', 700)

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isFetchNextPageError,
        isLoading,
        isLoadingError,
        refetch,
    } = useInfiniteQuery(streamQueries.list(search.committed))

    const streams = useMemo(
        () => data?.pages.flatMap(page => page.data) ?? [],
        [data]
    )

    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <SearchInput
            label="Search streams"
            onChange={search.setText}
            placeholder="Search Stream"
            value={search.text}
        />
    )

    return (
        <PageContent
            filters={filterContent}
            subtitle="Live streams from professional players"
            title="Streams">
            {isLoading && streams.length === 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton
                            animationType="pulse"
                            className="bg-pb-graymid rounded-xl border border-white/5 overflow-hidden"
                            key={i}>
                            <div className="h-12" />
                            <div className="aspect-video bg-white/5" />
                        </Skeleton>
                    ))}
                </div>
            )}

            {streams.length > 0 && (
                <VirtualGrid
                    columns={GRID_COLUMNS}
                    estimateRowSize={260}
                    gap={12}
                    items={streams}
                    renderItem={stream => <StreamCard stream={stream} />}
                />
            )}

            {streams.length === 0 && !isLoading && (
                <EmptyState
                    icon="streams"
                    message="No streams currently online"
                />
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

function StreamCard({ stream }: { stream: LiveStream }) {
    const player = stream.player
    const flagCode = player.nationalities[0]?.code
    const [isPlaying, setIsPlaying] = useState(false)
    const previewUrl = twitchPreviewUrl(stream.username)
    const embedUrl = twitchEmbedUrl(stream.username)

    return (
        <div className="flex flex-col rounded-xl bg-pb-graymid border border-white/5 overflow-hidden hover:border-white/10 transition-colors">
            <Link
                className="flex h-12 px-3 justify-between items-center min-w-0"
                to={`/player/${player.slug}`}>
                <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="bg-[#151515] w-7 h-7 rounded-full overflow-hidden flex-shrink-0">
                        <img
                            alt=""
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                            src={getPlayerImage(player.photo)}
                        />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1 text-[13px] font-bold min-w-0">
                            <Flag
                                className="!w-4 !h-3 object-cover rounded-sm flex-shrink-0"
                                code={flagCode}
                            />
                            <span className="truncate">
                                {player.rosterName}
                            </span>
                        </div>
                        <span className="text-2xs text-white/50 truncate">
                            {stream.username}
                        </span>
                    </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                    <RoleIcon
                        className="w-3.5 h-3.5 flex-shrink-0"
                        role={player.role}
                    />
                    <div className="flex items-center gap-1 text-xs font-bold">
                        <div className="w-2 h-2 rounded-full bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]" />
                        {stream.viewerCount > 0 && (
                            <span className="text-2xs tabular-nums text-white/60">
                                {stream.viewerCount}
                            </span>
                        )}
                    </div>
                </div>
            </Link>

            {isPlaying ? (
                <iframe
                    allowFullScreen
                    className="aspect-video w-full"
                    src={embedUrl}
                    title={`${stream.username} on Twitch`}
                />
            ) : (
                <button
                    className="group relative block w-full text-left"
                    onClick={() => {
                        setIsPlaying(true)
                    }}
                    type="button">
                    <img
                        alt="Stream Preview"
                        className="aspect-video object-cover w-full"
                        referrerPolicy="no-referrer"
                        src={previewUrl}
                    />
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
