import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

export function usePlayerQuery(slug: string | undefined) {
    return useQuery({
        queryKey: ['player', slug],
        queryFn: () => api.player(slug!),
        enabled: !!slug,
    })
}
