import type { ReactNode } from 'react'

import { cn } from 'cn'
import { InView } from 'react-intersection-observer'

import type { AsyncSelectOption } from '@/components/filters/async-select.utils.ts'

import { Button } from '@/components/ui/button.tsx'
import {
    Command,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command.tsx'
import { Spinner } from '@/components/ui/spinner.tsx'

import type { AsyncOptionsQuery } from './use-async-options.ts'

export interface OptionsListProps {
    ariaLabel: string
    isSelected: (value: string) => boolean
    onSelect: (option: AsyncSelectOption) => void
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

export function OptionsList({
    ariaLabel,
    isSelected,
    onSelect,
    options,
    placeholder,
    query,
    renderOption,
    search,
    setSearch,
}: OptionsListProps) {
    return (
        <Command
            className="bg-transparent p-0"
            label={ariaLabel}
            shouldFilter={false}>
            <div className="relative border-b border-white/5 p-1.5">
                <CommandInput
                    className="text-sm font-semibold text-white placeholder:text-white/30"
                    onValueChange={setSearch}
                    placeholder={placeholder}
                    value={search}
                />
                {query.isLoading && (
                    <Spinner className="absolute top-1/2 right-4 -translate-y-1/2 text-brand-500" />
                )}
            </div>

            <CommandList className="p-2">
                <EmptyOptions count={options.length} query={query} />
                {options.map(option => {
                    const selected = isSelected(option.value)
                    return (
                        <CommandItem
                            className={cn(
                                'mb-1 gap-3 rounded-xl px-3 py-2 text-white/85 last:mb-0 data-selected:bg-white/5 data-selected:text-white',
                                selected && 'bg-brand-500/20 text-white'
                            )}
                            data-checked={selected}
                            key={option.value}
                            onSelect={() => {
                                onSelect(option)
                            }}
                            value={option.value}>
                            {renderOption ? (
                                renderOption(option, selected)
                            ) : (
                                <OptionRow option={option} />
                            )}
                        </CommandItem>
                    )
                })}
                {query.hasNextPage && !query.isFetchNextPageError && (
                    <InView
                        className="flex justify-center py-2"
                        onChange={inView => {
                            if (inView && !query.isFetchingNextPage)
                                void query.fetchNextPage()
                        }}>
                        <Spinner className="text-brand-500" />
                    </InView>
                )}
            </CommandList>
            {query.isFetchNextPageError && (
                <OptionsError
                    message="Could not load more options"
                    onRetry={() => void query.fetchNextPage()}
                />
            )}
        </Command>
    )
}

function EmptyOptions({
    count,
    query,
}: {
    count: number
    query: AsyncOptionsQuery
}) {
    if (count > 0 || query.isLoading) return null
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
}

function OptionRow({ option }: { option: AsyncSelectOption }) {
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
                onClick={onRetry}
                size="sm"
                type="button"
                variant="ghost">
                Retry
            </Button>
        </div>
    )
}
