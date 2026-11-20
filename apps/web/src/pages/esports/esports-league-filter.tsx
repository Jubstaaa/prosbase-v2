import { cn } from '@/lib/utils.ts'

import { ALL_LEAGUES, FOLLOWING } from './esports.constants.ts'
import type { EsportsLeagueRef } from '@prosbase/shared'

interface EsportsLeagueFilterProps {
    selected: string
    followingCount: number
    leagues: EsportsLeagueRef[]
    onChange: (slug: string) => void
}

export function EsportsLeagueFilter({ selected, followingCount, leagues, onChange }: EsportsLeagueFilterProps) {
    const options = [
        { slug: ALL_LEAGUES, name: 'All leagues', image: null },
        ...(followingCount > 0 ? [{ slug: FOLLOWING, name: `Following (${followingCount})`, image: null }] : []),
        ...leagues,
    ]

    return (
        <div className="flex w-full gap-2 overflow-x-auto [scrollbar-width:none]">
            {options.map((league) => (
                <button
                    key={league.slug}
                    type="button"
                    aria-pressed={selected === league.slug}
                    className={cn(
                        'flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-bold transition-colors',
                        selected === league.slug
                            ? 'border-brand-500/40 bg-brand-500/15 text-white'
                            : 'border-white/8 bg-pb-graylight text-white/50 hover:text-white',
                    )}
                    onClick={() => onChange(league.slug)}
                >
                    {league.image && <img referrerPolicy="no-referrer" src={league.image} alt="" className="h-4 w-4 object-contain" />}
                    {league.name}
                </button>
            ))}
        </div>
    )
}
