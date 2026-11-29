import { cn } from '@/lib/cn.ts'

import { DRAGON_ALIASES, DRAGON_LABELS } from './esports.utils.ts'

interface EsportsDragonIconProps {
    className: string
    dragon: string
}

export function DragonIcon({ className, dragon }: EsportsDragonIconProps) {
    const type = DRAGON_ALIASES[dragon.toLowerCase()] ?? dragon.toLowerCase()
    const label = DRAGON_LABELS[type] ?? dragon
    if (!DRAGON_LABELS[type])
        return (
            <span className={cn('rounded-full px-2 py-0.5', className)}>
                {label}
            </span>
        )
    return (
        <span
            className={cn(
                'flex h-7 w-7 items-center justify-center rounded-full',
                className
            )}
            title={label}>
            <img
                alt={label}
                className="h-5 w-5"
                loading="lazy"
                src={`https://raw.communitydragon.org/latest/game/assets/ux/minimap/icons/dragon_${type}.png`}
            />
        </span>
    )
}
