import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { Play } from 'lucide-react'
import { api } from '@/lib/api.ts'
import { cn, getPlayerImage } from '@/lib/utils.ts'
import { Flag } from '@/components/flag.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualGrid } from '@/components/virtual-grid.tsx'
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll.ts'

const GRID_COLUMNS = { default: 1, md: 2, lg: 3 }

export function StreamsPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 700)

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
    } = useInfiniteQuery({
        queryKey: ['streams', debouncedSearch],
        queryFn: ({ pageParam = 1 }) => api.streams({
            page: String(pageParam),
            limit: '9',
            ...(debouncedSearch ? { search: debouncedSearch } : {}),
        }),
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const meta = lastPage?.meta
            return meta?.hasNextPage ? meta.page + 1 : undefined
        },
    })

    const streams = useMemo(() =>
        data?.pages.flatMap(page => page.data) ?? [],
    [data])

    const { ref } = useInfiniteScroll(fetchNextPage, hasNextPage, isFetchingNextPage)

    if (isError) return <ErrorMessage />

    const filterContent = (
        <input
            type="text"
            placeholder="Search Stream"
            className="flex-1 bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
        />
    )

    return (
        <PageContent
            title="Streams"
            subtitle="Live streams from professional players"
            filters={filterContent}
        >
            {isLoading && streams.length === 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="bg-pb-graymid rounded-xl border border-white/5 overflow-hidden animate-pulse">
                            <div className="h-12" />
                            <div className="aspect-video bg-white/5" />
                        </div>
                    ))}
                </div>
            )}

            {streams.length > 0 && (
                <VirtualGrid
                    items={streams}
                    columns={GRID_COLUMNS}
                    estimateRowSize={260}
                    gap={12}
                    renderItem={(stream: any) => (
                        <StreamCard stream={stream} />
                    )}
                />
            )}

            {streams.length === 0 && !isLoading && (
                <EmptyState message="No streams currently online" icon="streams" />
            )}

            {isFetchingNextPage && (
                <div className="flex justify-center py-4">
                    <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                </div>
            )}
            <div ref={ref} className="h-1" />
        </PageContent>
    )
}

function StreamCard({ stream }: { stream: any }) {
    const player = stream.player
    const flagCode = player?.nationalities?.[0]?.code
    const [isPlaying, setIsPlaying] = useState(false)
    const previewUrl = `https://static-cdn.jtvnw.net/previews-ttv/live_user_${stream.username}-640x360.jpg`
    const embedUrl = `https://player.twitch.tv/?channel=${stream.username}&parent=${window.location.hostname}`

    return (
        <div className="flex flex-col rounded-xl bg-pb-graymid border border-white/5 overflow-hidden hover:border-white/10 transition-colors">
            <Link to={`/player/${player?.slug}`} className="flex h-12 px-3 justify-between items-center min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="bg-[#151515] w-7 h-7 rounded-full overflow-hidden flex-shrink-0">
                        <img referrerPolicy="no-referrer"
                            src={getPlayerImage(player?.photo)}
                            className="w-full h-full object-cover"
                            alt={player?.rosterName}
                        />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1 text-[13px] font-bold min-w-0">
                            <Flag code={flagCode} className="!w-4 !h-3 object-cover rounded-sm flex-shrink-0" />
                            <span className="truncate">{player?.rosterName}</span>
                        </div>
                        <span className="text-[11px] text-white/50 truncate">{stream.username}</span>
                    </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                    <RoleIcon role={player?.role} className="w-3.5 h-3.5 flex-shrink-0" />
                    <div className="flex items-center gap-1 text-xs font-bold">
                        <div className="w-2 h-2 rounded-full bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]" />
                        {stream.viewerCount > 0 && (
                            <span className="text-[11px] tabular-nums text-white/60">{stream.viewerCount}</span>
                        )}
                    </div>
                </div>
            </Link>

            {isPlaying ? (
                <iframe
                    src={embedUrl}
                    className="aspect-video w-full"
                    allowFullScreen
                />
            ) : (
                <button
                    type="button"
                    onClick={() => setIsPlaying(true)}
                    className="group relative block w-full text-left"
                >
                    <img referrerPolicy="no-referrer"
                        src={previewUrl}
                        className="aspect-video object-cover w-full"
                        alt="Stream Preview"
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
