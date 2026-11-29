import type { AsyncSelectPage } from '@/components/filters/async-select.utils.ts'

import { adminApi } from '@/lib/admin-api.ts'
import { getPlayerImage } from '@/lib/images.ts'

const MIN_SEARCH_LENGTH = 2

export async function loadAdminPlayerOptions({
    search,
}: {
    search: string
}): Promise<AsyncSelectPage> {
    const term = search.trim()
    if (term.length < MIN_SEARCH_LENGTH) return { data: [] }
    const players = await adminApi.searchPlayers(term)
    return {
        data: players.map(player => ({
            imageUrl: getPlayerImage(player.photo),
            label: player.rosterName ?? '',
            subtitle: player.team?.name ?? player.slug,
            value: String(player.id),
        })),
    }
}
