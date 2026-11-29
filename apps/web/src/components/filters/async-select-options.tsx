import type { ReactNode } from 'react'

import {
    Autocomplete,
    Button,
    Collection,
    ListBox,
    ListBoxLoadMoreItem,
    SearchField,
    Spinner,
} from '@heroui/react'
import { Check } from 'lucide-react'

import type { AsyncSelectOption } from '@/components/filters/async-select.utils.ts'

import { cn } from '@/lib/cn.ts'

import type { AsyncOptionsQuery } from './use-async-options.ts'

export interface OptionsPopoverProps {
    ariaLabel: string
    options: AsyncSelectOption[]
    placeholder: string
    query: AsyncOptionsQuery
    renderOption:
        | ((option: AsyncSelectOption, selected: boolean) => ReactNode)
        | undefined
    search: string
    setSearch: (search: string) => void
}

export function OptionImage({
    className,
    src,
}: {
    className: string
    src: string
}) {
    return (
        <img
            alt=""
            className={cn('object-cover', className)}
            referrerPolicy="no-referrer"
            src={src}
        />
    )
}

export function OptionsPopover({
    ariaLabel,
    options,
    placeholder,
    query,
    renderOption,
    search,
    setSearch,
}: OptionsPopoverProps) {
    return (
        <Autocomplete.Popover className="rounded-2xl border border-white/10 bg-pb-graymid p-0 shadow-2xl [--focus:var(--color-brand-500)]">
            <Autocomplete.Filter inputValue={search} onInputChange={setSearch}>
                <SearchField
                    aria-label={ariaLabel}
                    // eslint-disable-next-line jsx-a11y/no-autofocus -- the popover search field must take focus when the list opens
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
