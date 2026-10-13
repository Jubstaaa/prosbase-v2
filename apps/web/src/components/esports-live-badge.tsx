import { useEsportsSchedule } from '@/hooks/use-esports-schedule.ts'
import { LivePulse } from './live-pulse.tsx'

export function EsportsLiveBadge() {
    const { data: schedule } = useEsportsSchedule()
    const liveCount = schedule?.live.length ?? 0

    if (liveCount === 0) return null

    return (
        <span className="ml-1 flex items-center gap-1.5" aria-label={`${liveCount} live esports ${liveCount === 1 ? 'match' : 'matches'}`}>
            <span className="text-[11px] font-black tabular-nums text-red-400">{liveCount}</span>
            <LivePulse />
        </span>
    )
}
