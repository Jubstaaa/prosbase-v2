import type { QueryKey } from '@tanstack/react-query'

import { Autocomplete, Chip, type Key } from '@heroui/react'
import { type ReactNode, useMemo, useState } from 'react'
import { useDebounce } from 'use-debounce'

import {
    type AsyncSelectOption,
    resolveOption,
    selectedValuesOf,
} from '@/components/filters/async-select.utils.ts'
import { cn } from '@/lib/cn.ts'

import { OptionImage, OptionsPopover } from './async-select-options.tsx'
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

    function handleChange(next: Key | Key[] | null) {
        const [nextValue, nextOptions] = selectionOf(next, multiple, optionMap)
        onChange(nextValue, nextOptions)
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

            <OptionsPopover
                ariaLabel={ariaLabel ?? placeholder}
                options={options}
                placeholder={placeholder}
                query={query}
                renderOption={renderOption}
                search={search}
                setSearch={setSearch}
            />
        </Autocomplete>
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

function selectionOf(
    next: Key | Key[] | null,
    multiple: boolean,
    optionMap: Map<string, AsyncSelectOption>
): [null | string | string[], AsyncSelectOption | AsyncSelectOption[] | null] {
    if (multiple) {
        const values = Array.isArray(next) ? next.map(String) : []
        const nextOptions = values.map(nextValue =>
            resolveOption(optionMap, nextValue)
        )
        return [
            values.length > 0 ? values : null,
            nextOptions.length > 0 ? nextOptions : null,
        ]
    }

    const nextValue = next === null || Array.isArray(next) ? null : String(next)
    return [nextValue, nextValue ? resolveOption(optionMap, nextValue) : null]
}
