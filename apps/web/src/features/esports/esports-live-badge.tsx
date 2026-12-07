import { LivePulse } from '@/components/shared/live-pulse.tsx'
import { useEsportsSchedule } from '@/features/esports/use-esports-schedule.ts'

export function EsportsLiveBadge() {
    const { data: schedule } = useEsportsSchedule()
    const liveCount = schedule?.live.length ?? 0

    if (liveCount === 0) return null

    return (
        <span
            aria-label={`${liveCount} live esports ${liveCount === 1 ? 'match' : 'matches'}`}
            className="ml-1 flex items-center gap-1.5">
            <span className="text-2xs font-black tabular-nums text-red-400">
                {liveCount}
            </span>
            <LivePulse />
        </span>
    )
}
