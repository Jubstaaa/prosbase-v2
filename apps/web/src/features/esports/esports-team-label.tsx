import { isPlaceholderTeam } from '@/features/esports/esports.ts'
import { cn } from '@/lib/utils.ts'
import type { EsportsTeamRef } from '@prosbase/shared'

interface EsportsTeamLabelProps {
    showName?: boolean
    /** A team that lost: muted text, kept at 4.5:1 or better rather than faded with opacity. */
    dimmed?: boolean
    team: EsportsTeamRef
    className?: string
}

export function EsportsTeamLabel({ showName = false, dimmed = false, team, className }: EsportsTeamLabelProps) {
    const placeholder = isPlaceholderTeam(team)

    return (
        <span className={cn('flex min-w-0 items-center gap-2.5', className)}>
            {team.image && !placeholder ? (
                <img
                    referrerPolicy="no-referrer"
                    src={team.image}
                    alt=""
                    className={cn('h-6 w-6 shrink-0 object-contain', dimmed && 'opacity-40')}
                />
            ) : (
                <span className="h-6 w-6 shrink-0 rounded-md bg-pb-graylight" />
            )}
            <span className={cn('truncate font-semibold', placeholder && 'text-white/50', dimmed && !placeholder && 'text-white/60')}>
                {placeholder ? 'TBD' : team.code}
            </span>
            {showName && !placeholder && team.name !== team.code && (
                <span className="hidden truncate text-xs font-medium text-white/50 md:inline">{team.name}</span>
            )}
        </span>
    )
}
