import type { EsportsLeagueRef } from '@prosbase/shared/esports'

import { cn } from '@/lib/cn.ts'

import { ALL_LEAGUES, FOLLOWING } from '../../features/esports/esports.utils.ts'

interface EsportsLeagueFilterProps {
    followingCount: number
    leagues: EsportsLeagueRef[]
    onChange: (slug: string) => void
    selected: string
}

export function EsportsLeagueFilter({
    followingCount,
    leagues,
    onChange,
    selected,
}: EsportsLeagueFilterProps) {
    const options = [
        { image: null, name: 'All leagues', slug: ALL_LEAGUES },
        ...(followingCount > 0
            ? [
                  {
                      image: null,
                      name: `Following (${followingCount})`,
                      slug: FOLLOWING,
                  },
              ]
            : []),
        ...leagues,
    ]

    return (
        <div className="flex w-full gap-2 overflow-x-auto [scrollbar-width:none]">
            {options.map(league => (
                <button
                    aria-pressed={selected === league.slug}
                    className={cn(
                        'flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-bold transition-colors',
                        selected === league.slug
                            ? 'border-brand-500/40 bg-brand-500/15 text-white'
                            : 'border-white/8 bg-pb-graylight text-white/50 hover:text-white'
                    )}
                    key={league.slug}
                    onClick={() => {
                        onChange(league.slug)
                    }}
                    type="button">
                    {league.image && (
                        <img
                            alt=""
                            className="h-4 w-4 object-contain"
                            referrerPolicy="no-referrer"
                            src={league.image}
                        />
                    )}
                    {league.name}
                </button>
            ))}
        </div>
    )
}
