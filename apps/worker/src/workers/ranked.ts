import type { RiotLeagueEntry } from '@prosbase/shared'

export function findSoloQueue<T extends Pick<RiotLeagueEntry, 'queueType'>>(entries: T[]): T | undefined {
    return entries.find((entry) => entry.queueType === 'RANKED_SOLO_5x5')
}

export function rankLabel(entry: Pick<RiotLeagueEntry, 'tier' | 'rank'>): string {
    return `${entry.tier.toUpperCase()} ${entry.rank}`
}
