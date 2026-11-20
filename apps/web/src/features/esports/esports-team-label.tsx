import { isPlaceholderTeam } from '@/features/esports/esports.ts'
import { cn } from '@/lib/utils.ts'
import type { EsportsTeamRef } from '@prosbase/shared'

interface EsportsTeamLabelProps {
    showName?: boolean
    team: EsportsTeamRef
    className?: string
}

export function EsportsTeamLabel({ showName = false, team, className }: EsportsTeamLabelProps) {
    const placeholder = isPlaceholderTeam(team)

    return (
        <span className={cn('flex min-w-0 items-center gap-2.5', className)}>
            {team.image && !placeholder ? (
                <img referrerPolicy="no-referrer" src={team.image} alt="" className="h-6 w-6 shrink-0 object-contain" />
            ) : (
                <span className="h-6 w-6 shrink-0 rounded-md bg-pb-graylight" />
            )}
            <span className={cn('truncate font-semibold', placeholder && 'text-white/50')}>{placeholder ? 'TBD' : team.code}</span>
            {showName && !placeholder && team.name !== team.code && (
                <span className="hidden truncate text-xs font-medium text-white/50 md:inline">{team.name}</span>
            )}
        </span>
    )
}
