import type { AsyncSelectOption } from '@/components/filters/async-select.utils.ts'

import { api } from '../api.ts'
import { getPlayerImage } from '../images.ts'

export const playerOptions = {
    loadOptions: async ({
        limit,
        search,
    }: {
        limit: number
        search: string
    }): Promise<AsyncSelectOption[]> => {
        const result = await api.players({ limit, search })
        return result.data.map(player => ({
            imageUrl: getPlayerImage(player.photo),
            label: player.rosterName ?? '',
            subtitle: player.team?.name ?? null,
            value: player.slug,
        }))
    },
    queryKey: ['options', 'players'],
}
