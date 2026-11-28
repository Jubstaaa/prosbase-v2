import { useQuery } from '@tanstack/react-query'

import { esportsQueries } from './esports.queries.ts'

export function useEsportsSchedule() {
    return useQuery(esportsQueries.schedule())
}
