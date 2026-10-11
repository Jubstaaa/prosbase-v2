import { useMemo } from 'react'
import { EsportsMatchRow } from '@/components/esports-match-row.tsx'
import { useEsportsSchedule } from '@/hooks/use-esports-schedule.ts'
import type { TeamEsportsProps } from './team-esports.types.ts'

const MATCH_LIMIT = 4

export function TeamEsports({ teamSlug }: TeamEsportsProps) {
    const { data: schedule } = useEsportsSchedule()

    const events = useMemo(() => {
        if (!schedule) return []
        const involves = (event: typeof schedule.live[number]) => event.teams.some((team) => team.prosbaseSlug === teamSlug)
        return [
            ...schedule.upcoming.filter(involves).slice(0, MATCH_LIMIT),
            ...schedule.recent.filter(involves).slice(0, MATCH_LIMIT),
        ]
    }, [schedule, teamSlug])

    if (events.length === 0) return null

    return (
        <div className="flex flex-col gap-4">
            <h2 className="text-lg font-bold px-2">Esports Matches</h2>
            <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                {events.map((event) => <EsportsMatchRow key={event.matchId} showDate event={event} />)}
            </div>
        </div>
    )
}
