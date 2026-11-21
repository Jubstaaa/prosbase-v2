import { useMemo, useState, type ReactNode } from 'react'
import { useInfiniteQuery, type QueryKey } from '@tanstack/react-query'
import { Autocomplete, Button, Chip, Collection, ListBox, ListBoxLoadMoreItem, SearchField, Spinner, type Key } from '@heroui/react'
import { Check } from 'lucide-react'
import { useDebounce } from 'use-debounce'
import { cn } from '@/lib/cn.ts'
import {
    nextAsyncSelectPage,
    resolveOption,
    selectedValuesOf,
    toAsyncSelectPage,
    type AsyncSelectLoadResult,
    type AsyncSelectOption,
} from '@/components/async-select.utils.ts'

export type { AsyncSelectOption } from '@/components/async-select.utils.ts'

interface AsyncSelectProps {
    /** Identifies the option source; the search term is appended. */
    queryKey: QueryKey
    placeholder: string
    /** Accessible name; the placeholder when left out, since callers' visible labels are not linked to the field. */
    'aria-label'?: string
    value: string | string[] | null | undefined
    onChange: (value: string | string[] | null, option?: AsyncSelectOption | AsyncSelectOption[] | null) => void
    loadOptions: (params: { search: string; page: number; limit: number }) => AsyncSelectLoadResult | Promise<AsyncSelectLoadResult>
    multiple?: boolean
    limit?: number
    startIcon?: ReactNode
    className?: string
    selectedOptions?: AsyncSelectOption[]
    renderOption?: (option: AsyncSelectOption, selected: boolean) => ReactNode
    renderValue?: (option: AsyncSelectOption) => ReactNode
}

export function AsyncSelect({
    queryKey,
    placeholder,
    'aria-label': ariaLabel,
    value,
    onChange,
    loadOptions,
    multiple = false,
    limit = 20,
    startIcon,
    className,
    selectedOptions: selectedOptionsProp = [],
    renderOption,
    renderValue,
}: AsyncSelectProps) {
    const [isOpen, setIsOpen] = useState(false)
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 300)

    const selectedValues = useMemo(() => selectedValuesOf(value), [value])

    const query = useInfiniteQuery({
        queryKey: [...queryKey, debouncedSearch, limit],
        queryFn: async ({ pageParam }) =>
            toAsyncSelectPage(await loadOptions({ search: debouncedSearch, page: pageParam, limit }), pageParam),
        initialPageParam: 1,
        getNextPageParam: nextAsyncSelectPage,
        enabled: isOpen,
        staleTime: 60_000,
    })

    const options = useMemo(() => query.data?.pages.flatMap((page) => page.data) ?? [], [query.data])

    const optionMap = useMemo(
        () => new Map([...selectedOptionsProp, ...options].map((option) => [option.value, option] as const)),
        [options, selectedOptionsProp],
    )

    const selectedOptions = selectedValues.map((selectedValue) => resolveOption(optionMap, selectedValue))

    function handleChange(next: Key | Key[] | null) {
        if (multiple) {
            const values = Array.isArray(next) ? next.map(String) : []
            const nextOptions = values.map((nextValue) => resolveOption(optionMap, nextValue))
            onChange(values.length > 0 ? values : null, nextOptions.length > 0 ? nextOptions : null)
            return
        }

        const nextValue = next === null || Array.isArray(next) ? null : String(next)
        onChange(nextValue, nextValue ? resolveOption(optionMap, nextValue) : null)
    }

    return (
        <Autocomplete
            aria-label={ariaLabel ?? placeholder}
            placeholder={placeholder}
            selectionMode={multiple ? 'multiple' : 'single'}
            value={multiple ? selectedValues : (selectedValues[0] ?? null)}
            onChange={handleChange}
            onClear={() => setSearch('')}
            isOpen={isOpen}
            onOpenChange={setIsOpen}
            allowsEmptyCollection
            className={cn('w-full self-start', className)}
        >
            <Autocomplete.Trigger className="min-h-10 w-full items-center gap-2 rounded-xl border-white/5 bg-pb-graydark py-0 text-left text-sm text-white shadow-none transition-colors [--focus:var(--color-brand-500)] data-[hovered=true]:border-white/10 data-[hovered=true]:bg-pb-graydark">
                {startIcon && <span className="flex-shrink-0 text-white/60">{startIcon}</span>}
                {/* Drawn from our own option map: the kit's selected items only cover options already loaded. */}
                <Autocomplete.Value className="min-w-0 text-sm text-current">
                    {() => (
                        <SelectedValue
                            placeholder={placeholder}
                            multiple={multiple}
                            selectedOptions={selectedOptions}
                            renderValue={renderValue}
                        />
                    )}
                </Autocomplete.Value>
                <Autocomplete.ClearButton className="size-6 rounded-md p-1 text-white/50 hover:bg-transparent hover:text-white" />
                <Autocomplete.Indicator className="text-white/50" />
            </Autocomplete.Trigger>

            <Autocomplete.Popover className="rounded-2xl border border-white/10 bg-pb-graymid p-0 shadow-2xl [--focus:var(--color-brand-500)]">
                <Autocomplete.Filter inputValue={search} onInputChange={setSearch}>
                    <SearchField autoFocus aria-label={ariaLabel ?? placeholder} className="border-b border-white/5 p-2.5">
                        <SearchField.Group className="h-10 w-full rounded-xl border-white/5 bg-pb-graydark shadow-none">
                            <SearchField.Input
                                placeholder={placeholder}
                                className="px-3 text-sm font-semibold text-white placeholder:text-white/30"
                            />
                            {query.isLoading && <Spinner size="sm" color="current" className="me-3 text-brand-500" />}
                        </SearchField.Group>
                    </SearchField>

                    <ListBox
                        className="max-h-72 overflow-y-auto p-2"
                        renderEmptyState={() => {
                            if (query.isLoading) return null
                            if (query.isError) return <OptionsError message="Could not load options" onRetry={() => void query.refetch()} />
                            return <div className="px-3 py-6 text-center text-sm text-white/50">No results</div>
                        }}
                    >
                        <Collection items={options}>
                            {(option) => (
                                <ListBox.Item
                                    id={option.value}
                                    textValue={option.label}
                                    className="mb-1 gap-3 rounded-xl px-3 py-2 text-white/85 last:mb-0 data-[focused=true]:bg-white/5 data-[hovered=true]:bg-white/5 data-[selected=true]:bg-brand-500/20 data-[selected=true]:text-white"
                                >
                                    {({ isSelected }) =>
                                        renderOption ? (
                                            renderOption(option, isSelected)
                                        ) : (
                                            <OptionRow option={option} selected={isSelected} />
                                        )
                                    }
                                </ListBox.Item>
                            )}
                        </Collection>
                        {/* Dropped after a failure, or the sentinel would keep asking for the page that failed. */}
                        {!query.isFetchNextPageError && (
                            <ListBoxLoadMoreItem
                                isLoading={query.isFetchingNextPage}
                                onLoadMore={() => {
                                    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage()
                                }}
                                className="flex justify-center py-2"
                            >
                                <Spinner size="sm" color="current" className="text-brand-500" />
                            </ListBoxLoadMoreItem>
                        )}
                    </ListBox>
                    {query.isFetchNextPageError && (
                        <OptionsError message="Could not load more options" onRetry={() => void query.fetchNextPage()} />
                    )}
                </Autocomplete.Filter>
            </Autocomplete.Popover>
        </Autocomplete>
    )
}

interface SelectedValueProps {
    placeholder: string
    multiple: boolean
    selectedOptions: AsyncSelectOption[]
    renderValue?: (option: AsyncSelectOption) => ReactNode
}

function SelectedValue({ placeholder, multiple, selectedOptions, renderValue }: SelectedValueProps) {
    const [option] = selectedOptions
    if (!option) return <span className="text-white/50">{placeholder}</span>

    if (multiple) {
        return (
            <span className="flex items-center gap-1.5 overflow-hidden text-white">
                {selectedOptions.slice(0, 2).map((option) => (
                    <Chip
                        key={option.value}
                        className="max-w-[120px] gap-1 rounded-md bg-white/7 px-2 py-1 text-xs leading-4 font-semibold text-white"
                    >
                        {option.imageUrl && <OptionImage src={option.imageUrl} className="h-4 w-4 flex-shrink-0 rounded-sm" />}
                        <span className="truncate">{option.label}</span>
                    </Chip>
                ))}
                {selectedOptions.length > 2 && <span className="text-xs font-semibold text-white/60">+{selectedOptions.length - 2}</span>}
            </span>
        )
    }

    return (
        <span className="block truncate text-white">
            {renderValue ? (
                renderValue(option)
            ) : (
                <span className="flex items-center gap-1.5">
                    {option.imageUrl && <OptionImage src={option.imageUrl} className="h-4 w-4 flex-shrink-0 rounded-sm" />}
                    <span className="truncate">{option.label}</span>
                </span>
            )}
        </span>
    )
}

function OptionsError({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <div role="alert" className="flex flex-col items-center gap-2 px-3 py-6 text-center text-sm text-white/60">
            {message}
            <Button size="sm" variant="ghost" onPress={onRetry} className="text-brand-500">
                Retry
            </Button>
        </div>
    )
}

function OptionRow({ option, selected }: { option: AsyncSelectOption; selected: boolean }) {
    return (
        <>
            {option.imageUrl && <OptionImage src={option.imageUrl} className="h-7 w-7 rounded-lg" />}
            <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{option.label}</div>
                {option.subtitle && <div className="truncate text-xs text-white/50">{option.subtitle}</div>}
            </div>
            {selected && <Check className="h-4 w-4 text-brand-400" aria-hidden="true" />}
        </>
    )
}

function OptionImage({ src, className }: { src: string; className: string }) {
    return <img referrerPolicy="no-referrer" src={src} alt="" className={cn('object-cover', className)} />
}
