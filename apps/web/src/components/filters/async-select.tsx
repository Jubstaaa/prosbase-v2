import {
    Autocomplete,
    Button,
    Chip,
    Collection,
    type Key,
    ListBox,
    ListBoxLoadMoreItem,
    SearchField,
    Spinner,
} from '@heroui/react'
import { type QueryKey, useInfiniteQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { useDebounce } from 'use-debounce'

import {
    type AsyncSelectLoadResult,
    type AsyncSelectOption,
    nextAsyncSelectPage,
    resolveOption,
    selectedValuesOf,
    toAsyncSelectPage,
} from '@/components/filters/async-select.utils.ts'
import { cn } from '@/lib/cn.ts'

export type { AsyncSelectOption } from '@/components/filters/async-select.utils.ts'

interface AsyncSelectProps {
    'aria-label'?: string
    'className'?: string

    'limit'?: number
    'loadOptions': (params: {
        limit: number
        page: number
        search: string
    }) => AsyncSelectLoadResult | Promise<AsyncSelectLoadResult>
    'multiple'?: boolean
    'onChange': (
        value: null | string | string[],
        option?: AsyncSelectOption | AsyncSelectOption[] | null
    ) => void
    'placeholder': string
    'queryKey': QueryKey
    'renderOption'?: (option: AsyncSelectOption, selected: boolean) => ReactNode
    'renderValue'?: (option: AsyncSelectOption) => ReactNode
    'selectedOptions'?: AsyncSelectOption[]
    'startIcon'?: ReactNode
    'value': null | string | string[] | undefined
}

interface SelectedValueProps {
    multiple: boolean
    placeholder: string
    renderValue?: ((option: AsyncSelectOption) => ReactNode) | undefined
    selectedOptions: AsyncSelectOption[]
}

export function AsyncSelect({
    'aria-label': ariaLabel,
    className,
    limit = 20,
    loadOptions,
    multiple = false,
    onChange,
    placeholder,
    queryKey,
    renderOption,
    renderValue,
    'selectedOptions': selectedOptionsProp = [],
    startIcon,
    value,
}: AsyncSelectProps) {
    const [isOpen, setIsOpen] = useState(false)
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 300)

    const selectedValues = useMemo(() => selectedValuesOf(value), [value])

    /* eslint-disable perfectionist/sort-objects */
    const query = useInfiniteQuery({
        enabled: isOpen,
        queryFn: async ({ pageParam }) =>
            toAsyncSelectPage(
                await loadOptions({
                    limit,
                    page: pageParam,
                    search: debouncedSearch,
                }),
                pageParam
            ),
        initialPageParam: 1,
        getNextPageParam: nextAsyncSelectPage,
        queryKey: [...queryKey, debouncedSearch, limit],
        staleTime: 60_000,
    })
    /* eslint-enable perfectionist/sort-objects */

    const options = useMemo(
        () => query.data?.pages.flatMap(page => page.data) ?? [],
        [query.data]
    )

    const optionMap = useMemo(
        () =>
            new Map(
                [...selectedOptionsProp, ...options].map(
                    option => [option.value, option] as const
                )
            ),
        [options, selectedOptionsProp]
    )

    const selectedOptions = selectedValues.map(selectedValue =>
        resolveOption(optionMap, selectedValue)
    )

    function handleChange(next: Key | Key[] | null) {
        if (multiple) {
            const values = Array.isArray(next) ? next.map(String) : []
            const nextOptions = values.map(nextValue =>
                resolveOption(optionMap, nextValue)
            )
            onChange(
                values.length > 0 ? values : null,
                nextOptions.length > 0 ? nextOptions : null
            )
            return
        }

        const nextValue =
            next === null || Array.isArray(next) ? null : String(next)
        onChange(
            nextValue,
            nextValue ? resolveOption(optionMap, nextValue) : null
        )
    }

    return (
        <Autocomplete
            allowsEmptyCollection
            aria-label={ariaLabel ?? placeholder}
            className={cn('w-full self-start', className)}
            isOpen={isOpen}
            onChange={handleChange}
            onClear={() => {
                setSearch('')
            }}
            onOpenChange={setIsOpen}
            placeholder={placeholder}
            selectionMode={multiple ? 'multiple' : 'single'}
            value={multiple ? selectedValues : (selectedValues[0] ?? null)}>
            <Autocomplete.Trigger className="min-h-10 w-full items-center gap-2 rounded-xl border-white/5 bg-pb-graydark py-0 text-left text-sm text-white shadow-none transition-colors [--focus:var(--color-brand-500)] data-[hovered=true]:border-white/10 data-[hovered=true]:bg-pb-graydark">
                {startIcon && (
                    <span className="flex-shrink-0 text-white/60">
                        {startIcon}
                    </span>
                )}
                <Autocomplete.Value className="min-w-0 text-sm text-current">
                    {() => (
                        <SelectedValue
                            multiple={multiple}
                            placeholder={placeholder}
                            renderValue={renderValue}
                            selectedOptions={selectedOptions}
                        />
                    )}
                </Autocomplete.Value>
                <Autocomplete.ClearButton className="size-6 rounded-md p-1 text-white/50 hover:bg-transparent hover:text-white" />
                <Autocomplete.Indicator className="text-white/50" />
            </Autocomplete.Trigger>

            <Autocomplete.Popover className="rounded-2xl border border-white/10 bg-pb-graymid p-0 shadow-2xl [--focus:var(--color-brand-500)]">
                <Autocomplete.Filter
                    inputValue={search}
                    onInputChange={setSearch}>
                    <SearchField
                        aria-label={ariaLabel ?? placeholder}
                        // eslint-disable-next-line jsx-a11y/no-autofocus
                        autoFocus
                        className="border-b border-white/5 p-2.5">
                        <SearchField.Group className="h-10 w-full rounded-xl border-white/5 bg-pb-graydark shadow-none">
                            <SearchField.Input
                                className="px-3 text-sm font-semibold text-white placeholder:text-white/30"
                                placeholder={placeholder}
                            />
                            {query.isLoading && (
                                <Spinner
                                    className="me-3 text-brand-500"
                                    color="current"
                                    size="sm"
                                />
                            )}
                        </SearchField.Group>
                    </SearchField>

                    <ListBox
                        className="max-h-72 overflow-y-auto p-2"
                        renderEmptyState={() => {
                            if (query.isLoading) return null
                            if (query.isError)
                                return (
                                    <OptionsError
                                        message="Could not load options"
                                        onRetry={() => void query.refetch()}
                                    />
                                )
                            return (
                                <div className="px-3 py-6 text-center text-sm text-white/50">
                                    No results
                                </div>
                            )
                        }}>
                        <Collection items={options}>
                            {option => (
                                <ListBox.Item
                                    className="mb-1 gap-3 rounded-xl px-3 py-2 text-white/85 last:mb-0 data-[focused=true]:bg-white/5 data-[hovered=true]:bg-white/5 data-[selected=true]:bg-brand-500/20 data-[selected=true]:text-white"
                                    id={option.value}
                                    textValue={option.label}>
                                    {({ isSelected }) =>
                                        renderOption ? (
                                            renderOption(option, isSelected)
                                        ) : (
                                            <OptionRow
                                                option={option}
                                                selected={isSelected}
                                            />
                                        )
                                    }
                                </ListBox.Item>
                            )}
                        </Collection>
                        {!query.isFetchNextPageError && (
                            <ListBoxLoadMoreItem
                                className="flex justify-center py-2"
                                isLoading={query.isFetchingNextPage}
                                onLoadMore={() => {
                                    if (
                                        query.hasNextPage &&
                                        !query.isFetchingNextPage
                                    )
                                        void query.fetchNextPage()
                                }}>
                                <Spinner
                                    className="text-brand-500"
                                    color="current"
                                    size="sm"
                                />
                            </ListBoxLoadMoreItem>
                        )}
                    </ListBox>
                    {query.isFetchNextPageError && (
                        <OptionsError
                            message="Could not load more options"
                            onRetry={() => void query.fetchNextPage()}
                        />
                    )}
                </Autocomplete.Filter>
            </Autocomplete.Popover>
        </Autocomplete>
    )
}

function OptionImage({ className, src }: { className: string; src: string }) {
    return (
        <img
            alt=""
            className={cn('object-cover', className)}
            referrerPolicy="no-referrer"
            src={src}
        />
    )
}

function OptionRow({
    option,
    selected,
}: {
    option: AsyncSelectOption
    selected: boolean
}) {
    return (
        <>
            {option.imageUrl && (
                <OptionImage
                    className="h-7 w-7 rounded-lg"
                    src={option.imageUrl}
                />
            )}
            <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">
                    {option.label}
                </div>
                {option.subtitle && (
                    <div className="truncate text-xs text-white/50">
                        {option.subtitle}
                    </div>
                )}
            </div>
            {selected && (
                <Check aria-hidden="true" className="h-4 w-4 text-brand-400" />
            )}
        </>
    )
}

function OptionsError({
    message,
    onRetry,
}: {
    message: string
    onRetry: () => void
}) {
    return (
        <div
            className="flex flex-col items-center gap-2 px-3 py-6 text-center text-sm text-white/60"
            role="alert">
            {message}
            <Button
                className="text-brand-500"
                onPress={onRetry}
                size="sm"
                variant="ghost">
                Retry
            </Button>
        </div>
    )
}

function SelectedValue({
    multiple,
    placeholder,
    renderValue,
    selectedOptions,
}: SelectedValueProps) {
    const [option] = selectedOptions
    if (!option) return <span className="text-white/50">{placeholder}</span>

    if (multiple) {
        return (
            <span className="flex items-center gap-1.5 overflow-hidden text-white">
                {selectedOptions.slice(0, 2).map(option => (
                    <Chip
                        className="max-w-[120px] gap-1 rounded-md bg-white/7 px-2 py-1 text-xs leading-4 font-semibold text-white"
                        key={option.value}>
                        {option.imageUrl && (
                            <OptionImage
                                className="h-4 w-4 flex-shrink-0 rounded-sm"
                                src={option.imageUrl}
                            />
                        )}
                        <span className="truncate">{option.label}</span>
                    </Chip>
                ))}
                {selectedOptions.length > 2 && (
                    <span className="text-xs font-semibold text-white/60">
                        +{selectedOptions.length - 2}
                    </span>
                )}
            </span>
        )
    }

    return (
        <span className="block truncate text-white">
            {renderValue ? (
                renderValue(option)
            ) : (
                <span className="flex items-center gap-1.5">
                    {option.imageUrl && (
                        <OptionImage
                            className="h-4 w-4 flex-shrink-0 rounded-sm"
                            src={option.imageUrl}
                        />
                    )}
                    <span className="truncate">{option.label}</span>
                </span>
            )}
        </span>
    )
}
