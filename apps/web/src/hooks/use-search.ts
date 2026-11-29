import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'

import { api } from '@/lib/api.ts'

export const MIN_SEARCH_LENGTH = 2
const DEBOUNCE_MS = 250

export function useSearch(input: string) {
    const [term] = useDebounce(input.trim(), DEBOUNCE_MS)
    const isSearchable = term.length >= MIN_SEARCH_LENGTH
    const { data, isError, isFetching } = useQuery({
        enabled: isSearchable,
        placeholderData: keepPreviousData,
        queryFn: () => api.search(term),
        queryKey: ['search', term],
    })
    return { data, isError, isFetching, isSearchable, term }
}
