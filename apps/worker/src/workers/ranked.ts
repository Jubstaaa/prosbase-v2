import type { RiotLeagueEntry } from '@prosbase/shared/api'

export function findSoloQueue<T extends Pick<RiotLeagueEntry, 'queueType'>>(
    entries: T[]
): T | undefined {
    return entries.find(entry => entry.queueType === 'RANKED_SOLO_5x5')
}

export function rankLabel(
    entry: Pick<RiotLeagueEntry, 'rank' | 'tier'>
): string {
    return `${entry.tier.toUpperCase()} ${entry.rank}`
}
