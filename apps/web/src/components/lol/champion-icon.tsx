import { memo } from 'react'

import { cn } from '@/lib/cn.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'
import { useChampionsByKey } from '@/lib/lol/use-ddragon.ts'

interface ChampionIconProps {
    championId: null | number
    className?: string
    size?: 'lg' | 'md' | 'sm'
}

const SIZE_MAP = {
    lg: 'w-12 h-12',
    md: 'w-8 h-8',
    sm: 'w-6 h-6',
}

const SIZE_PX = {
    lg: 48,
    md: 32,
    sm: 24,
}

export const ChampionIcon = memo(function ChampionIcon({
    championId,
    className,
    size = 'md',
}: ChampionIconProps) {
    const ddragon = useDdragon()
    const { data: champions } = useChampionsByKey()

    const champ = championId ? champions?.get(championId) : undefined
    if (!champ) {
        return (
            <div
                className={cn(
                    'bg-pb-graylight rounded-lg',
                    SIZE_MAP[size],
                    className
                )}
            />
        )
    }

    return (
        <img
            alt={champ.name}
            className={cn('rounded-lg object-cover', SIZE_MAP[size], className)}
            height={SIZE_PX[size]}
            loading="lazy"
            referrerPolicy="no-referrer"
            src={ddragon.champion(champ.image.full)}
            width={SIZE_PX[size]}
        />
    )
})
