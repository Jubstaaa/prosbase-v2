export type AsyncSelectLoadResult = AsyncSelectOption[] | AsyncSelectPage

export interface AsyncSelectOption {
    imageUrl?: null | string
    label: string
    subtitle?: null | string
    value: string
}

export interface AsyncSelectPage {
    data: AsyncSelectOption[]
    meta?: { hasNextPage?: boolean; page?: number }
}

export function nextAsyncSelectPage(
    lastPage: AsyncSelectPage
): number | undefined {
    return lastPage.meta?.hasNextPage
        ? (lastPage.meta.page ?? 1) + 1
        : undefined
}

export function resolveOption(
    optionMap: ReadonlyMap<string, AsyncSelectOption>,
    value: string
): AsyncSelectOption {
    return optionMap.get(value) ?? { label: value, value }
}

export function selectedValuesOf(
    value: null | string | string[] | undefined
): string[] {
    if (Array.isArray(value)) return value
    return value ? [value] : []
}

export function toAsyncSelectPage(
    result: AsyncSelectLoadResult,
    page: number
): AsyncSelectPage {
    if (Array.isArray(result))
        return { data: result, meta: { hasNextPage: false, page } }
    return result
}
