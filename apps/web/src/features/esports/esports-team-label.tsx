import type { EsportsTeamRef } from '@prosbase/shared/esports'

import { isPlaceholderTeam } from '@/features/esports/esports.ts'
import { cn } from '@/lib/cn.ts'

interface EsportsTeamLabelProps {
    className?: string

    dimmed?: boolean
    showName?: boolean
    team: EsportsTeamRef
}

export function EsportsTeamLabel({
    className,
    dimmed = false,
    showName = false,
    team,
}: EsportsTeamLabelProps) {
    const placeholder = isPlaceholderTeam(team)

    return (
        <span className={cn('flex min-w-0 items-center gap-2.5', className)}>
            {team.image && !placeholder ? (
                <img
                    alt=""
                    className={cn(
                        'h-6 w-6 shrink-0 object-contain',
                        dimmed && 'opacity-40'
                    )}
                    referrerPolicy="no-referrer"
                    src={team.image}
                />
            ) : (
                <span className="h-6 w-6 shrink-0 rounded-md bg-pb-graylight" />
            )}
            <span
                className={cn(
                    'truncate font-semibold',
                    placeholder && 'text-white/50',
                    dimmed && !placeholder && 'text-white/60'
                )}>
                {placeholder ? 'TBD' : team.code}
            </span>
            {showName && !placeholder && team.name !== team.code && (
                <span className="hidden truncate text-xs font-medium text-white/50 md:inline">
                    {team.name}
                </span>
            )}
        </span>
    )
}
