import { useMemo } from 'react'

import { EsportsMatchRow } from '@/features/esports/esports-match-row.tsx'
import { involvesTeam } from '@/features/esports/esports.ts'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { useEsportsSchedule } from '@/features/esports/use-esports-schedule.ts'

import { HomeSection } from './home-section.tsx'

const ESPORTS_MATCHES = 4

export function HomeEsports() {
    const { followedTeams } = useEsportsPrefs()
    const { data: schedule } = useEsportsSchedule()

    const events = useMemo(() => {
        if (!schedule) return []
        const next = [...schedule.live, ...schedule.upcoming]
        const isFollowed = (event: (typeof next)[number]) =>
            involvesTeam(event.teams, followedTeams) ? 0 : 1
        return next
            .sort((a, b) => isFollowed(a) - isFollowed(b))
            .slice(0, ESPORTS_MATCHES)
    }, [schedule, followedTeams])

    if (events.length === 0) return null

    return (
        <HomeSection
            icon="leagues"
            title={schedule?.live.length ? 'Esports Live' : 'Esports Up Next'}
            viewAllTo="/esports">
            <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                {events.map(event => (
                    <EsportsMatchRow
                        event={event}
                        key={event.matchId}
                        showDate
                    />
                ))}
            </div>
        </HomeSection>
    )
}
