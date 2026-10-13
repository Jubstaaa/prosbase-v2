import { cn } from '@/lib/utils.ts'

import type { EsportsAnnouncedEvent, EsportsAnnouncementBannerProps } from './esports.types.ts'

const MESSAGES: Record<EsportsAnnouncedEvent, string> = {
    firstBlood: 'draws first blood',
    kill: 'takes a kill',
    tower: 'destroys a turret',
    inhibitor: 'destroys an inhibitor',
    dragon: 'slays the Dragon',
    baron: 'slays Baron Nashor',
}

export function EsportsAnnouncementBanner({ announcement, blueCode, redCode }: EsportsAnnouncementBannerProps) {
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
                {isBlue ? blueCode : redCode} {MESSAGES[announcement.event]}
            </div>
        </div>
    )
}
