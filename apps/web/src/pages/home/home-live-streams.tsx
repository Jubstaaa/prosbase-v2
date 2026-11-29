import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { getPlayerImage } from '@/lib/images.ts'
import { streamQueries } from '@/pages/streams/streams.queries.ts'

import { HomeSection } from './home-section.tsx'
import { SectionError, SectionSkeleton } from './home-status.tsx'

const LIVE_STREAMS = 6

export function HomeLiveStreams() {
    const query = useQuery(streamQueries.live(LIVE_STREAMS))
    const liveStreams = query.data?.data ?? []

    return (
        <HomeSection icon="streams" title="Live Now" viewAllTo="/streams">
            {query.isLoading && <SectionSkeleton rows={2} />}
            <SectionError query={query} />
            {!query.isLoading &&
                !query.isLoadingError &&
                liveStreams.length === 0 && (
                    <p className="text-xs text-white/50">
                        No pro players are streaming right now.
                    </p>
                )}
            {liveStreams.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {liveStreams.map(stream => (
                        <Link
                            className="flex items-center gap-3 rounded-xl border border-white/5 bg-pb-graymid px-3 py-2.5 transition-colors hover:border-brand-500/30"
                            key={stream.username}
                            to={`/player/${stream.player.slug}`}>
                            <img
                                alt=""
                                className="h-9 w-9 shrink-0 rounded-full bg-[#151515] object-cover object-top"
                                referrerPolicy="no-referrer"
                                src={getPlayerImage(stream.player.photo)}
                            />
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-[13px] font-bold">
                                    {stream.player.rosterName}
                                </p>
                                <p className="truncate text-2xs text-white/50">
                                    {stream.username}
                                </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]" />
                                {stream.viewerCount > 0 && (
                                    <span className="text-2xs tabular-nums text-white/50">
                                        {stream.viewerCount}
                                    </span>
                                )}
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </HomeSection>
    )
}
