import type { getStreamSource } from '@/pages/player/player.utils.ts'

import { useHydrated } from '@/hooks/use-hydrated.ts'
import { cn } from '@/lib/cn.ts'
import { twitchEmbedUrl, twitchUsername } from '@/lib/links/twitch.ts'

export function PlayerStreamCard({
    source,
}: {
    source: ReturnType<typeof getStreamSource>
}) {
    const hydrated = useHydrated()

    if (!source) {
        return null
    }

    const stream = source.type === 'live' ? source.stream : null
    const channel = stream?.username ?? twitchUsername(source.link)
    const twitchHref = channel
        ? `https://twitch.tv/${encodeURIComponent(channel)}`
        : source.link
    const canEmbedTwitch = !!channel

    return (
        <div className="bg-pb-graymid rounded-[28px] flex flex-col overflow-hidden border border-white/5">
            <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-2">
                    <div
                        className={cn(
                            'w-2.5 h-2.5 rounded-full',
                            stream
                                ? 'bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]'
                                : 'bg-white/25'
                        )}
                    />
                    <span className="font-bold text-sm">
                        {stream ? 'Live on Twitch' : 'Twitch'}
                    </span>
                    {stream && stream.viewerCount > 0 && (
                        <span className="text-xs opacity-70">
                            {stream.viewerCount} viewers
                        </span>
                    )}
                </div>
                <a
                    className="text-xs bg-pb-grayhover px-3 py-1.5 rounded-lg hover:bg-pb-graylight transition-colors font-semibold"
                    href={twitchHref}
                    rel="noopener noreferrer"
                    target="_blank">
                    Open Twitch
                </a>
            </div>
            {canEmbedTwitch ? (
                stream ? (
                    hydrated ? (
                        <iframe
                            allowFullScreen
                            className="w-full aspect-video"
                            src={twitchEmbedUrl(channel)}
                            title={`${channel} on Twitch`}
                        />
                    ) : (
                        <div className="w-full aspect-video" />
                    )
                ) : (
                    <div className="px-4 pb-4 text-sm text-white/60">
                        Not live right now.
                    </div>
                )
            ) : (
                <div className="px-4 pb-4 text-sm text-white/60">
                    Twitch link available.
                </div>
            )}
        </div>
    )
}
