import { cn } from '@/lib/utils.ts'

import { DRAGON_ALIASES, DRAGON_LABELS } from './esports.constants.ts'

interface EsportsDragonIconProps {
    dragon: string
    className: string
}

// The in-game minimap glyphs, one per dragon type.
export function DragonIcon({ dragon, className }: EsportsDragonIconProps) {
    const type = DRAGON_ALIASES[dragon.toLowerCase()] ?? dragon.toLowerCase()
    const label = DRAGON_LABELS[type] ?? dragon
    if (!DRAGON_LABELS[type]) return <span className={cn('rounded-full px-2 py-0.5', className)}>{label}</span>
    return (
        <span title={label} className={cn('flex h-7 w-7 items-center justify-center rounded-full', className)}>
            <img
                src={`https://raw.communitydragon.org/latest/game/assets/ux/minimap/icons/dragon_${type}.png`}
                alt={label}
                className="h-5 w-5"
                loading="lazy"
            />
        </span>
    )
}
