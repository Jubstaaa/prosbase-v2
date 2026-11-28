import { useQuery } from '@tanstack/react-query'

import { playerQueries } from './player.queries.ts'

export function usePlayerQuery(slug: string | undefined) {
    return useQuery({ ...playerQueries.detail(slug ?? ''), enabled: !!slug })
}
