import { getQueryClient } from '@/lib/query-client.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'

import { prefetch } from './prefetch.ts'

export { PlayerPage as default } from '@/pages/player/player.tsx'

export const clientLoader = prefetch('slug', value =>
    getQueryClient()
        .query(playerQueries.detail(value))
        .catch(() => undefined)
)

export function loader() {
    return null
}
