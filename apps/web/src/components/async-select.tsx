import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, LoaderCircle, X } from 'lucide-react'
import { useDebounce } from 'use-debounce'
import { cn } from '@/lib/utils.ts'

export interface AsyncSelectOption {
    value: string
    label: string
    subtitle?: string | null
    imageUrl?: string | null
}

interface AsyncSelectProps {
    queryKey: string
    placeholder: string
    value: string | string[] | null | undefined
    onChange: (value: string | string[] | null, option?: AsyncSelectOption | AsyncSelectOption[] | null) => void
    loadOptions: (params: { search: string; page: number; limit: number }) => Promise<
        | {
              data: AsyncSelectOption[]
              meta?: { hasNextPage?: boolean; page?: number }
          }
        | AsyncSelectOption[]
    >
    multiple?: boolean
    limit?: number
    startIcon?: React.ReactNode
    className?: string
    selectedOptions?: AsyncSelectOption[]
    renderOption?: (option: AsyncSelectOption, selected: boolean) => React.ReactNode
    renderValue?: (option: AsyncSelectOption) => React.ReactNode
}

export function AsyncSelect({
    queryKey,
    placeholder,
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
    const [open, setOpen] = useState(false)
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 300)
    const rootRef = useRef<HTMLDivElement | null>(null)
    const popoverRef = useRef<HTMLDivElement | null>(null)
    const listRef = useRef<HTMLDivElement | null>(null)
    const inputRef = useRef<HTMLInputElement | null>(null)
    const [popoverStyle, setPopoverStyle] = useState<{ top: number; left: number; width: number } | null>(null)

    const selectedValues = useMemo(() => (Array.isArray(value) ? value : value ? [value] : []), [value])

    useEffect(() => {
        function onPointerDown(event: MouseEvent) {
            const target = event.target as Node
            const clickedTrigger = rootRef.current?.contains(target)
            const clickedPopover = popoverRef.current?.contains(target)

            if (!clickedTrigger && !clickedPopover) {
                setOpen(false)
            }
        }

        document.addEventListener('mousedown', onPointerDown)
        return () => document.removeEventListener('mousedown', onPointerDown)
    }, [])

    useEffect(() => {
        if (open) inputRef.current?.focus()
    }, [open])

    useLayoutEffect(() => {
        if (!open) return

        function updatePosition() {
            const rect = rootRef.current?.getBoundingClientRect()
            if (!rect) return

            setPopoverStyle({
                top: rect.bottom + 8,
                left: rect.left,
                width: rect.width,
            })
        }

        updatePosition()
        window.addEventListener('resize', updatePosition)
        window.addEventListener('scroll', updatePosition, true)

        return () => {
            window.removeEventListener('resize', updatePosition)
            window.removeEventListener('scroll', updatePosition, true)
        }
    }, [open])

    const query = useInfiniteQuery({
        queryKey: [queryKey, debouncedSearch],
        queryFn: async ({ pageParam = 1 }) => {
            const result = await loadOptions({ search: debouncedSearch, page: Number(pageParam), limit })
            if (Array.isArray(result)) {
                return {
                    data: result,
                    meta: {
                        hasNextPage: false,
                        page: Number(pageParam),
                    },
                }
            }
            return result
        },
        initialPageParam: 1,
        getNextPageParam: (lastPage) => (lastPage.meta?.hasNextPage ? (lastPage.meta.page ?? 1) + 1 : undefined),
        enabled: open,
        staleTime: 60_000,
    })

    const options = useMemo(() => query.data?.pages.flatMap((page) => page.data) ?? [], [query.data])

    const optionMap = useMemo(() => {
        const entries = [...selectedOptionsProp, ...options].map((option) => [option.value, option] as const)
        return new Map(entries)
    }, [options, selectedOptionsProp])

    const selectedOptions = selectedValues.map(
        (selectedValue) => optionMap.get(selectedValue) ?? { value: selectedValue, label: selectedValue },
    )

    const isLoadingOptions = query.isLoading || query.isFetchingNextPage

    useEffect(() => {
        const node = listRef.current
        if (!node) return

        const onScroll = () => {
            if (!query.hasNextPage || query.isFetchingNextPage) return
            if (node.scrollTop + node.clientHeight >= node.scrollHeight - 120) {
                // Resolves even when the fetch fails; the failure lands on the query state.
                void query.fetchNextPage()
            }
        }

        node.addEventListener('scroll', onScroll)
        return () => node.removeEventListener('scroll', onScroll)
    }, [query])

    function toggleValue(nextValue: string) {
        if (multiple) {
            const next = selectedValues.includes(nextValue)
                ? selectedValues.filter((value) => value !== nextValue)
                : [...selectedValues, nextValue]
            const nextOptions = next.map((value) => optionMap.get(value) ?? { value, label: value })
            onChange(next.length > 0 ? next : null, nextOptions.length > 0 ? nextOptions : null)
            return
        }

        const nextSelection = nextValue === selectedValues[0] ? null : nextValue
        onChange(nextSelection, nextSelection ? (optionMap.get(nextSelection) ?? { value: nextSelection, label: nextSelection }) : null)
        setOpen(false)
    }

    function clearSelection(event: React.MouseEvent) {
        event.stopPropagation()
        onChange(null, null)
        setSearch('')
    }

    return (
        <div ref={rootRef} className={cn('relative w-full self-start', className)}>
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                className="w-full min-h-10 rounded-xl border border-white/5 bg-pb-graydark px-3 text-left text-sm text-white transition-colors hover:border-white/10"
            >
                <div className="flex items-center gap-2">
                    {startIcon && <span className="flex-shrink-0 text-white/60">{startIcon}</span>}
                    <div className="min-w-0 flex-1">
                        {selectedOptions.length === 0 ? (
                            <span className="text-white/50">{placeholder}</span>
                        ) : multiple ? (
                            <div className="flex items-center gap-1.5 overflow-hidden">
                                {selectedOptions.slice(0, 2).map((option) => (
                                    <span
                                        key={option.value}
                                        className="flex items-center gap-1 max-w-[120px] rounded-md bg-white/7 px-2 py-1 text-xs font-semibold text-white"
                                    >
                                        {option.imageUrl && (
                                            <img
                                                referrerPolicy="no-referrer"
                                                src={option.imageUrl}
                                                alt=""
                                                className="w-4 h-4 rounded-sm object-cover flex-shrink-0"
                                            />
                                        )}
                                        <span className="truncate">{option.label}</span>
                                    </span>
                                ))}
                                {selectedOptions.length > 2 && (
                                    <span className="text-xs font-semibold text-white/60">+{selectedOptions.length - 2}</span>
                                )}
                            </div>
                        ) : (
                            <div className="truncate">
                                {renderValue ? (
                                    renderValue(selectedOptions[0])
                                ) : (
                                    <span className="flex items-center gap-1.5">
                                        {selectedOptions[0].imageUrl && (
                                            <img
                                                referrerPolicy="no-referrer"
                                                src={selectedOptions[0].imageUrl}
                                                alt=""
                                                className="w-4 h-4 rounded-sm object-cover flex-shrink-0"
                                            />
                                        )}
                                        <span className="truncate">{selectedOptions[0].label}</span>
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                    {selectedOptions.length > 0 && (
                        <span onClick={clearSelection} className="cursor-pointer text-white/40 transition-colors hover:text-white">
                            <X className="h-4 w-4" />
                        </span>
                    )}
                    {isLoadingOptions ? (
                        <LoaderCircle className="h-4 w-4 animate-spin text-brand-500" />
                    ) : (
                        <ChevronDown className={cn('h-4 w-4 text-white/40 transition-transform', open && 'rotate-180')} />
                    )}
                </div>
            </button>

            {open &&
                popoverStyle &&
                createPortal(
                    <div
                        ref={popoverRef}
                        className="fixed z-[220] overflow-hidden rounded-2xl border border-white/10 bg-pb-graymid shadow-2xl"
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={(event) => event.stopPropagation()}
                        style={{
                            top: popoverStyle.top,
                            left: popoverStyle.left,
                            width: popoverStyle.width,
                        }}
                    >
                        <div className="border-b border-white/5 p-2.5">
                            <input
                                ref={inputRef}
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder={placeholder}
                                className="h-10 w-full rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white outline-none focus:border-brand-500/50"
                            />
                        </div>

                        <div ref={listRef} className="max-h-72 overflow-y-auto p-2">
                            {options.map((option) => {
                                const selected = selectedValues.includes(option.value)
                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        onClick={() => toggleValue(option.value)}
                                        className={cn(
                                            'mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors last:mb-0',
                                            selected ? 'bg-brand-500/20 text-white' : 'text-white/85 hover:bg-white/5',
                                        )}
                                    >
                                        {renderOption ? (
                                            renderOption(option, selected)
                                        ) : (
                                            <>
                                                {option.imageUrl && (
                                                    <img
                                                        referrerPolicy="no-referrer"
                                                        src={option.imageUrl}
                                                        alt={option.label}
                                                        className="h-7 w-7 rounded-lg object-cover"
                                                    />
                                                )}
                                                <div className="min-w-0 flex-1">
                                                    <div className="truncate text-sm font-semibold">{option.label}</div>
                                                    {option.subtitle && (
                                                        <div className="truncate text-xs text-white/45">{option.subtitle}</div>
                                                    )}
                                                </div>
                                                {selected && <Check className="h-4 w-4 text-brand-400" />}
                                            </>
                                        )}
                                    </button>
                                )
                            })}

                            {!query.isLoading && options.length === 0 && (
                                <div className="px-3 py-6 text-center text-sm text-white/45">No results</div>
                            )}
                        </div>
                    </div>,
                    document.body,
                )}
        </div>
    )
}
