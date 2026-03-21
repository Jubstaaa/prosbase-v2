import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { getLatestVersion, championIcon } from '@/lib/ddragon.ts'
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

export function ChampionIcon({ championId, size = 'md', className }: ChampionIconProps) {
    const { data: champions } = useQuery({
        queryKey: ['champions'],
        queryFn: api.champions,
        staleTime: Infinity,
    })

    if (!championId || !champions) {
        return <div className={cn('bg-dark-700 rounded-lg', SIZE_MAP[size], className)} />
    }

    const champ = champions.find((c: any) => c.id === championId)
    if (!champ) {
        return <div className={cn('bg-dark-700 rounded-lg', SIZE_MAP[size], className)} />
    }

    return (
        <img
            src={championIcon('latest', champ.image)}
            alt={champ.name}
            className={cn('rounded-lg object-cover', SIZE_MAP[size], className)}
        />
    )
}
