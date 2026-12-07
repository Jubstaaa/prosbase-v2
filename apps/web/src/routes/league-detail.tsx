import { getQueryClient } from '@/lib/query-client.ts'
import { leagueQueries } from '@/pages/leagues/league.queries.ts'

import { prefetch } from './prefetch.ts'

export { LeagueDetailPage as default } from '@/pages/leagues/league-detail.tsx'

export const clientLoader = prefetch('slug', value =>
    getQueryClient()
        .query(leagueQueries.detail(value))
        .catch(() => undefined)
)

export function loader() {
    return null
}
