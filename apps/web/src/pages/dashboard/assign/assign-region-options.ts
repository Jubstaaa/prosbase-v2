import { SUMMONER_REGIONS } from '@prosbase/shared/constants'

export function loadRegionOptions({ search }: { search: string }) {
    const normalized = search.trim().toLowerCase()

    return {
        data: SUMMONER_REGIONS.filter(entry =>
            `${entry.code} ${entry.name}`.toLowerCase().includes(normalized)
        ).map(entry => ({
            label: entry.code,
            subtitle: entry.name,
            value: entry.code,
        })),
    }
}
