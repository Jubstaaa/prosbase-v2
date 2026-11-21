import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'
import { api } from '@/lib/api.ts'

export const MIN_SEARCH_LENGTH = 2
const DEBOUNCE_MS = 250

// The search page and the command palette search the same index the same way.
export function useSearch(input: string) {
    const [term] = useDebounce(input.trim(), DEBOUNCE_MS)
    const isSearchable = term.length >= MIN_SEARCH_LENGTH
    const { data, isFetching, isError } = useQuery({
        queryKey: ['search', term],
        queryFn: () => api.search(term),
        enabled: isSearchable,
        placeholderData: keepPreviousData,
    })
    return { data, isFetching, isError, term, isSearchable }
}
