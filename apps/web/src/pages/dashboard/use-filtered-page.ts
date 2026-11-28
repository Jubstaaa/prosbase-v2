import { useState } from 'react'

export function useFilteredPage(...filters: unknown[]) {
    const [page, setPage] = useState(1)
    const [appliedFilters, setAppliedFilters] = useState(filters)

    const filtersChanged =
        filters.length !== appliedFilters.length ||
        filters.some(
            (filter, index) => !Object.is(filter, appliedFilters[index])
        )
    if (filtersChanged) {
        setAppliedFilters(filters)
        setPage(1)
    }

    return [filtersChanged ? 1 : page, setPage] as const
}
