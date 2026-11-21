import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError } from './api.ts'

export const ADMIN_SESSION_QUERY_KEY = ['admin-auth-me']

export function createQueryClient(): QueryClient {
    // An expired admin session surfaces as a 401 on whichever dashboard request runs
    // next. Re-checking the session lets the dashboard guard send the admin to the
    // login page instead of leaving them on a page that can no longer load or save.
    const onError = (error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
            void queryClient.invalidateQueries({ queryKey: ADMIN_SESSION_QUERY_KEY })
        }
    }

    const queryClient = new QueryClient({
        queryCache: new QueryCache({ onError }),
        mutationCache: new MutationCache({ onError }),
        defaultOptions: {
            queries: {
                staleTime: 30 * 1000,
                // A 4xx (not found, bad input, signed out) comes back the same, so only outages are retried.
                retry: (failureCount, error) => failureCount < 1 && !(error instanceof ApiError && error.status < 500),
            },
        },
    })

    return queryClient
}
