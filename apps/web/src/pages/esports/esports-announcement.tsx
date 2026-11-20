import { cn } from '@/lib/utils.ts'

import { eventHeadline } from './esports.utils.ts'
import type { EsportsGameEvent } from '@prosbase/shared'

interface EsportsAnnouncementBannerProps {
    blueCode: string
    redCode: string
    announcement: EsportsGameEvent | null
}

export function EsportsAnnouncementBanner({ blueCode, redCode, announcement }: EsportsAnnouncementBannerProps) {
    if (!announcement) return null
    const isBlue = announcement.side === 'blue'

    return (
        <div className="pointer-events-none fixed inset-x-4 top-20 z-50 flex justify-center">
            <div
                key={announcement.id}
                role="status"
                className={cn(
                    'animate-drop-in rounded-full border px-5 py-2.5 text-sm font-black shadow-xl backdrop-blur',
                    isBlue ? 'border-pb-blue/40 bg-pb-blue/25 text-blue-100' : 'border-pb-red/40 bg-pb-red/25 text-red-100',
                )}
            >
                {eventHeadline(announcement, isBlue ? blueCode : redCode)}
            </div>
        </div>
    )
}
