import { cn } from '@/lib/utils.ts'

import { isPlaceholderTeam } from './esports.utils.ts'
import type { EsportsTeamLabelProps } from './esports.types.ts'

export function EsportsTeamLabel({ team, className }: EsportsTeamLabelProps) {
    const placeholder = isPlaceholderTeam(team)

    return (
        <span className={cn('flex min-w-0 items-center gap-2.5', className)}>
            {team.image && !placeholder ? (
                <img referrerPolicy="no-referrer" src={team.image} alt="" className="h-6 w-6 shrink-0 object-contain" />
            ) : (
                <span className="h-6 w-6 shrink-0 rounded-md bg-pb-graylight" />
            )}
            <span className={cn('truncate font-semibold', placeholder && 'text-white/30')}>
                {placeholder ? 'TBD' : team.code}
            </span>
        </span>
    )
}
