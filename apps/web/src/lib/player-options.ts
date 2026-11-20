import type { AsyncSelectOption } from '@/components/async-select.utils.ts'
import { api } from './api.ts'
import { getPlayerImage } from './images.ts'

// Pro players by slug, for the search boxes that filter a page by player.
export const playerOptions = {
    queryKey: ['options', 'players'],
    loadOptions: async ({ search, limit }: { search: string; limit: number }): Promise<AsyncSelectOption[]> => {
        const result = await api.players({ search, limit })
        return result.data.map((player) => ({
            value: player.slug,
            label: player.rosterName ?? '',
            subtitle: player.team?.name ?? null,
            imageUrl: getPlayerImage(player.photo),
        }))
    },
}
