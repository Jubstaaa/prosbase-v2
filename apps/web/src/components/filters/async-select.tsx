import type { QueryKey } from '@tanstack/react-query'

import { cn } from 'cn'
import { ChevronDown, X } from 'lucide-react'
import { type ReactNode, useId, useMemo, useState } from 'react'
import { useDebounce } from 'use-debounce'

import {
    type AsyncSelectOption,
    resolveOption,
    selectedValuesOf,
} from '@/components/filters/async-select.utils.ts'
import { Badge } from '@/components/ui/badge.tsx'
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover.tsx'

import { OptionImage, OptionsList } from './async-select-options.tsx'
import { type LoadOptions, useAsyncOptions } from './use-async-options.ts'

export type { AsyncSelectOption } from '@/components/filters/async-select.utils.ts'

interface AsyncSelectProps {
    'aria-label'?: string
    'className'?: string

    'limit'?: number
    'loadOptions': LoadOptions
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

    const query = useAsyncOptions({
        isOpen,
        limit,
        loadOptions,
        queryKey,
        search: debouncedSearch,
    })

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

    function select(option: AsyncSelectOption) {
        if (!multiple) {
            onChange(option.value, option)
            setIsOpen(false)
            return
        }
        const values = selectedValues.includes(option.value)
            ? selectedValues.filter(selected => selected !== option.value)
            : [...selectedValues, option.value]
        emit(values)
    }

    function emit(values: string[]) {
        onChange(...changeOf(values, multiple, optionMap))
    }

    const label = ariaLabel ?? placeholder

    return (
        <Popover onOpenChange={setIsOpen} open={isOpen}>
            <SelectTrigger
                className={className}
                label={label}
                onClear={
                    selectedValues.length > 0
                        ? () => {
                              setSearch('')
                              emit([])
                          }
                        : undefined
                }
                startIcon={startIcon}>
                <SelectedValue
                    multiple={multiple}
                    placeholder={placeholder}
                    renderValue={renderValue}
                    selectedOptions={selectedOptions}
                />
            </SelectTrigger>

            <PopoverContent
                align="start"
                className="w-(--radix-popover-trigger-width) min-w-64 rounded-2xl border border-white/10 bg-pb-graymid p-0 shadow-2xl ring-0">
                <OptionsList
                    ariaLabel={label}
                    isSelected={optionValue =>
                        selectedValues.includes(optionValue)
                    }
                    onSelect={select}
                    options={options}
                    placeholder={placeholder}
                    query={query}
                    renderOption={renderOption}
                    search={search}
                    setSearch={setSearch}
                />
            </PopoverContent>
        </Popover>
    )
}

function changeOf(
    values: string[],
    multiple: boolean,
    optionMap: Map<string, AsyncSelectOption>
): [null | string | string[], AsyncSelectOption | AsyncSelectOption[] | null] {
    const [first] = values
    if (first === undefined) return [null, null]
    if (!multiple) return [first, resolveOption(optionMap, first)]
    return [values, values.map(value => resolveOption(optionMap, value))]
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
                    <Badge
                        className="h-auto max-w-[120px] gap-1 rounded-md border-0 bg-white/7 px-2 py-1 text-xs leading-4 font-semibold text-white"
                        key={option.value}>
                        {option.imageUrl && (
                            <OptionImage
                                className="h-4 w-4 flex-shrink-0 rounded-sm"
                                src={option.imageUrl}
                            />
                        )}
                        <span className="truncate">{option.label}</span>
                    </Badge>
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

function SelectTrigger({
    children,
    className,
    label,
    onClear,
    startIcon,
}: {
    children: ReactNode
    className: string | undefined
    label: string
    onClear: (() => void) | undefined
    startIcon: ReactNode
}) {
    const id = useId()

    return (
        <div className={cn('relative w-full self-start', className)}>
            <PopoverTrigger asChild>
                <button
                    aria-labelledby={`${id}-label ${id}-value`}
                    className="flex min-h-10 w-full items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 pr-16 text-left text-sm text-white transition-colors outline-none hover:border-white/10 focus-visible:border-brand-500"
                    type="button">
                    {startIcon && (
                        <span className="flex-shrink-0 text-white/60">
                            {startIcon}
                        </span>
                    )}
                    <span className="sr-only" id={`${id}-label`}>
                        {label}
                    </span>
                    <span
                        className="min-w-0 flex-1 text-sm text-current"
                        id={`${id}-value`}>
                        {children}
                    </span>
                </button>
            </PopoverTrigger>
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-1 text-white/50">
                {onClear && (
                    <button
                        aria-label="Clear"
                        className="pointer-events-auto size-6 rounded-md p-1 hover:text-white"
                        onClick={onClear}
                        type="button">
                        <X className="size-4" />
                    </button>
                )}
                <ChevronDown aria-hidden="true" className="size-4" />
            </span>
        </div>
    )
}
