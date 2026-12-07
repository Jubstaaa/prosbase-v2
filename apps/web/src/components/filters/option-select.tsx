import type { ReactNode } from 'react'

import { cn } from 'cn'

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select.tsx'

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
    return (
        <Select
            onValueChange={selected => {
                onChange(
                    options.find(option => option.value === selected)?.value ??
                        null
                )
            }}
            required={isRequired}
            value={value ?? ''}>
            <SelectTrigger
                aria-label={label}
                className={cn(
                    'flex min-h-10 w-full items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 text-left text-sm text-white shadow-none transition-colors hover:border-white/10 focus-visible:border-brand-500 data-placeholder:text-white/50 dark:bg-pb-graydark dark:hover:bg-pb-graydark [&>svg]:text-white/50',
                    className
                )}>
                {startIcon && (
                    <span className="flex-shrink-0 text-white/60">
                        {startIcon}
                    </span>
                )}
                <span className="min-w-0 flex-1 truncate text-left">
                    <SelectValue placeholder={placeholder} />
                </span>
            </SelectTrigger>
            <SelectContent
                className="max-h-72 rounded-2xl border border-white/10 bg-pb-graymid p-2 shadow-2xl ring-0"
                position="popper">
                {options.map(option => (
                    <SelectItem
                        className="mb-1 gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-white/85 last:mb-0 focus:bg-white/5 focus:text-white data-[state=checked]:bg-brand-500/20 data-[state=checked]:text-white [&_svg]:text-brand-400"
                        key={option.value}
                        value={option.value}>
                        {option.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    )
}
