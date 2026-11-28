import { useMemo } from 'react'

import { EsportsFollowButton } from '@/features/esports/esports-follow-button.tsx'
import { EsportsMatchRow } from '@/features/esports/esports-match-row.tsx'
import { useEsportsSchedule } from '@/features/esports/use-esports-schedule.ts'

interface TeamEsportsProps {
    teamName: string
    teamSlug: string
}

const MATCH_LIMIT = 4

export function TeamEsports({ teamName, teamSlug }: TeamEsportsProps) {
    const { data: schedule } = useEsportsSchedule()

    const events = useMemo(() => {
        if (!schedule) return []
        const involves = (event: (typeof schedule.live)[number]) =>
            event.teams.some(team => team.prosbaseSlug === teamSlug)
        return [
            ...schedule.upcoming.filter(involves).slice(0, MATCH_LIMIT),
            ...schedule.recent.filter(involves).slice(0, MATCH_LIMIT),
        ]
    }, [schedule, teamSlug])

    if (events.length === 0) return null

    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 px-2">
                <h2 className="text-lg font-bold">Esports Matches</h2>
                <EsportsFollowButton teamKey={teamSlug} teamName={teamName} />
            </div>
            <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                {events.map(event => (
                    <EsportsMatchRow
                        event={event}
                        key={event.matchId}
                        showDate
                    />
                ))}
            </div>
        </div>
    )
}
