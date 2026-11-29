import type { PlayerPeak } from '@prosbase/shared/player'

interface PlayerPeakContextProps {
    peak?: null | PlayerPeak | undefined
}

export function PlayerPeakContext({ peak }: PlayerPeakContextProps) {
    if (!peak?.rank || !peak.region) return null

    return (
        <span className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-white/50">
            {peak.regionPosition && (
                <span className="rounded-md bg-brand-500/15 px-1.5 py-0.5 font-black text-brand-500">
                    #{peak.regionPosition} {peak.region}
                </span>
            )}
            {peak.regionPosition
                ? peak.split
                : [peak.region, peak.split ?? 'Current split'].join(' · ')}
        </span>
    )
}
