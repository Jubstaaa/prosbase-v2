import type { EsportsGameEvent } from '@prosbase/shared/esports'

import { cn } from '@/lib/cn.ts'

import { eventHeadline } from '../../features/esports/esports.utils.ts'

interface EsportsAnnouncementBannerProps {
    announcement: EsportsGameEvent | null
    blueCode: string
    redCode: string
}

export function EsportsAnnouncementBanner({
    announcement,
    blueCode,
    redCode,
}: EsportsAnnouncementBannerProps) {
    if (!announcement) return null
    const isBlue = announcement.side === 'blue'

    return (
        <div className="pointer-events-none fixed inset-x-4 top-20 z-50 flex justify-center">
            <div
                className={cn(
                    'animate-drop-in rounded-full border px-5 py-2.5 text-sm font-black shadow-xl backdrop-blur',
                    isBlue
                        ? 'border-pb-blue/40 bg-pb-blue/25 text-blue-100'
                        : 'border-pb-red/40 bg-pb-red/25 text-red-100'
                )}
                key={announcement.id}
                role="status">
                {eventHeadline(announcement, isBlue ? blueCode : redCode)}
            </div>
        </div>
    )
}
