import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

const SCHEDULE_REFETCH_MS = 30_000

export function useEsportsSchedule() {
    return useQuery({
        queryKey: ['esports-schedule'],
        queryFn: api.esportsSchedule,
        refetchInterval: SCHEDULE_REFETCH_MS,
    })
}
