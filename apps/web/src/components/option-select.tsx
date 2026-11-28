import type { ReactNode } from 'react'

import { type Key, ListBox, Select } from '@heroui/react'
import { Check } from 'lucide-react'

import { cn } from '@/lib/cn.ts'

export interface SelectOption<V extends string> {
    label: string
    value: V
}

interface OptionSelectProps<V extends string> {
    className?: string
    isRequired?: boolean
    label: string
    onChange: (value: null | V) => void
    options: readonly SelectOption<V>[]
    placeholder: string
    startIcon?: ReactNode
    value: null | V
}

export function OptionSelect<V extends string>({
    className,
    isRequired = false,
    label,
    onChange,
    options,
    placeholder,
    startIcon,
    value,
}: OptionSelectProps<V>) {
    const handleChange = (key: Key | null) => {
        onChange(options.find(option => option.value === key)?.value ?? null)
    }

    return (
        <Select
            aria-label={label}
            className={cn('w-full', className)}
            isRequired={isRequired}
            onChange={handleChange}
            placeholder={placeholder}
            value={value}>
            <Select.Trigger className="flex min-h-10 w-full items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 text-left text-sm text-white shadow-none transition-colors [--focus:var(--color-brand-500)] data-[hovered=true]:border-white/10">
                {startIcon && (
                    <span className="flex-shrink-0 text-white/60">
                        {startIcon}
                    </span>
                )}
                <Select.Value className="min-w-0 flex-1 truncate text-sm text-current data-[placeholder=true]:text-white/50" />
                <Select.Indicator className="text-white/50" />
            </Select.Trigger>
            <Select.Popover className="rounded-2xl border border-white/10 bg-pb-graymid p-2 shadow-2xl [--focus:var(--color-brand-500)]">
                <ListBox className="max-h-72 overflow-y-auto">
                    {options.map(option => (
                        <ListBox.Item
                            className="mb-1 gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-white/85 last:mb-0 data-[focused=true]:bg-white/5 data-[hovered=true]:bg-white/5 data-[selected=true]:bg-brand-500/20 data-[selected=true]:text-white"
                            id={option.value}
                            key={option.value}
                            textValue={option.label}>
                            {({ isSelected }) => (
                                <>
                                    <span className="min-w-0 flex-1 truncate">
                                        {option.label}
                                    </span>
                                    {isSelected && (
                                        <Check
                                            aria-hidden="true"
                                            className="h-4 w-4 text-brand-400"
                                        />
                                    )}
                                </>
                            )}
                        </ListBox.Item>
                    ))}
                </ListBox>
            </Select.Popover>
        </Select>
    )
}
