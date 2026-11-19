export interface AsyncSelectOption {
    value: string
    label: string
    subtitle?: string | null
    imageUrl?: string | null
}

export interface AsyncSelectPage {
    data: AsyncSelectOption[]
    meta?: { hasNextPage?: boolean; page?: number }
}

export type AsyncSelectLoadResult = AsyncSelectPage | AsyncSelectOption[]

// A loader may return a bare array when it has nothing to page through.
export function toAsyncSelectPage(result: AsyncSelectLoadResult, page: number): AsyncSelectPage {
    if (Array.isArray(result)) return { data: result, meta: { hasNextPage: false, page } }
    return result
}

export function nextAsyncSelectPage(lastPage: AsyncSelectPage): number | undefined {
    return lastPage.meta?.hasNextPage ? (lastPage.meta.page ?? 1) + 1 : undefined
}

export function selectedValuesOf(value: string | string[] | null | undefined): string[] {
    if (Array.isArray(value)) return value
    return value ? [value] : []
}

// A selected value whose option is not loaded yet still shows something: its raw value.
export function resolveOption(optionMap: ReadonlyMap<string, AsyncSelectOption>, value: string): AsyncSelectOption {
    return optionMap.get(value) ?? { value, label: value }
}
