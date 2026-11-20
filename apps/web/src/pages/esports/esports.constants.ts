import type { EsportsTab } from './esports.types.ts'

interface EsportsTabOption {
    id: EsportsTab
    label: string
}

export const LIVE_MATCH_REFETCH_MS = 10_000
export const PENDING_MATCH_REFETCH_MS = 60_000
export const ESPORTS_SOUNDS_URL = 'https://prosbasev2.fra1.digitaloceanspaces.com/system/sounds/esports'
export const FEED_SETTLED_MS = 10 * 60_000
export const ANNOUNCEMENT_MS = 5000

export const ALL_LEAGUES = 'all'
export const FOLLOWING = 'following'

export const ESPORTS_TABS: EsportsTabOption[] = [
    { id: 'live', label: 'Live' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'results', label: 'Results' },
]

export const DRAGON_LABELS: Record<string, string> = {
    infernal: 'Infernal',
    mountain: 'Mountain',
    ocean: 'Ocean',
    cloud: 'Cloud',
    hextech: 'Hextech',
    chemtech: 'Chemtech',
    elder: 'Elder',
}

export const DRAGON_ALIASES: Record<string, string> = {
    fire: 'infernal',
    earth: 'mountain',
    water: 'ocean',
    air: 'cloud',
}

export const MULTIKILL_LABELS: Record<number, string> = {
    2: 'Double kill',
    3: 'Triple kill',
    4: 'Quadra kill',
    5: 'Pentakill',
}
