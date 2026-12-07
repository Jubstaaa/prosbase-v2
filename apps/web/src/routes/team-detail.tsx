import { getQueryClient } from '@/lib/query-client.ts'
import { teamQueries } from '@/pages/teams/team.queries.ts'

import { prefetch } from './prefetch.ts'

export { TeamDetailPage as default } from '@/pages/teams/team-detail.tsx'

export const clientLoader = prefetch('slug', value =>
    getQueryClient()
        .query(teamQueries.detail(value))
        .catch(() => undefined)
)

export function loader() {
    return null
}
