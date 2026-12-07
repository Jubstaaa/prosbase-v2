import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { ApiError } from './api-core.ts'

export const ADMIN_SESSION_QUERY_KEY = ['admin-auth-me']

export function createQueryClient(): QueryClient {
    const onError = (error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
            void queryClient.invalidateQueries({
                queryKey: ADMIN_SESSION_QUERY_KEY,
            })
        }
    }

    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                retry: (failureCount, error) =>
                    failureCount < 1 &&
                    !(error instanceof ApiError && error.status < 500),
                staleTime: 30 * 1000,
            },
        },
        mutationCache: new MutationCache({ onError }),
        queryCache: new QueryCache({ onError }),
    })

    return queryClient
}

let browserQueryClient: QueryClient | undefined

export function getQueryClient(): QueryClient {
    if (typeof window === 'undefined') return createQueryClient()
    browserQueryClient ??= createQueryClient()
    return browserQueryClient
}
