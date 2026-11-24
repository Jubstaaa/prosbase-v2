import { adminApi } from '@/lib/api.ts'
import { getPlayerImage, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import type { AsyncSelectPage } from '@/components/async-select.utils.ts'

const MIN_SEARCH_LENGTH = 2

// Player picker options for dashboard forms: any player, manual or from Leaguepedia.
export async function loadAdminPlayerOptions({ search }: { search: string }): Promise<AsyncSelectPage> {
    const term = search.trim()
    if (term.length < MIN_SEARCH_LENGTH) return { data: [] }
    const players = await adminApi.searchPlayers(term)
    return {
        data: players.map((player) => ({
            value: String(player.id),
            label: player.rosterName ?? '',
            subtitle: player.team?.name ?? player.slug,
            imageUrl: getPlayerImage(player.photo, SMALL_IMAGE_WIDTH),
        })),
    }
}
