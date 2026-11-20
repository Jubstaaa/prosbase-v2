import { memo } from 'react'
import { dd } from '@/lib/ddragon.ts'
import { useChampionsByKey } from '@/lib/use-ddragon.ts'
import { cn } from '@/lib/utils.ts'

interface ChampionIconProps {
    championId: number | null
    size?: 'sm' | 'md' | 'lg'
    className?: string
}

const SIZE_MAP = {
    sm: 'w-6 h-6',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
}

const SIZE_PX = {
    sm: 24,
    md: 32,
    lg: 48,
}

export const ChampionIcon = memo(function ChampionIcon({ championId, size = 'md', className }: ChampionIconProps) {
    const { data: champions } = useChampionsByKey()

    const champ = championId ? champions?.get(championId) : undefined
    if (!champ) {
        return <div className={cn('bg-pb-graylight rounded-lg', SIZE_MAP[size], className)} />
    }

    return (
        <img
            referrerPolicy="no-referrer"
            src={dd.images.champion(champ.image.full)}
            alt={champ.name}
            width={SIZE_PX[size]}
            height={SIZE_PX[size]}
            loading="lazy"
            className={cn('rounded-lg object-cover', SIZE_MAP[size], className)}
        />
    )
})
