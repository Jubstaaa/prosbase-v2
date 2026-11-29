import { type QueryKey, useInfiniteQuery } from '@tanstack/react-query'

import {
    type AsyncSelectLoadResult,
    nextAsyncSelectPage,
    toAsyncSelectPage,
} from '@/components/filters/async-select.utils.ts'

export type AsyncOptionsQuery = ReturnType<typeof useAsyncOptions>

export type LoadOptions = (params: {
    limit: number
    page: number
    search: string
}) => AsyncSelectLoadResult | Promise<AsyncSelectLoadResult>

export function useAsyncOptions({
    isOpen,
    limit,
    loadOptions,
    queryKey,
    search,
}: {
    isOpen: boolean
    limit: number
    loadOptions: LoadOptions
    queryKey: QueryKey
    search: string
}) {
    return useInfiniteQuery({
        queryFn: async ({ pageParam }) =>
            toAsyncSelectPage(
                await loadOptions({
                    limit,
                    page: pageParam,
                    search,
                }),
                pageParam
            ),
        initialPageParam: 1,
        getNextPageParam: nextAsyncSelectPage,
        enabled: isOpen,
        queryKey: [...queryKey, search, limit],
        staleTime: 60_000,
    })
}
