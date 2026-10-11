import { useMemo } from 'react'
import { EsportsMatchRow } from '@/components/esports-match-row.tsx'
import { useEsportsSchedule } from '@/hooks/use-esports-schedule.ts'
import { HomeSection } from './home-section.tsx'

const ESPORTS_MATCHES = 4

export function HomeEsports() {
    const { data: schedule } = useEsportsSchedule()

    const events = useMemo(
        () => (schedule ? [...schedule.live, ...schedule.upcoming].slice(0, ESPORTS_MATCHES) : []),
        [schedule],
    )

    if (events.length === 0) return null

    return (
        <HomeSection icon="leagues" title={schedule?.live.length ? 'Esports Live' : 'Esports Up Next'} viewAllTo="/esports">
            <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                {events.map((event) => <EsportsMatchRow key={event.matchId} showDate event={event} />)}
            </div>
        </HomeSection>
    )
}
