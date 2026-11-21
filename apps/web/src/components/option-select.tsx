import type { ReactNode } from 'react'
import { ListBox, Select, type Key } from '@heroui/react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/cn.ts'

export interface SelectOption<V extends string> {
    value: V
    label: string
}

interface OptionSelectProps<V extends string> {
    /** Accessible name of the field. */
    label: string
    placeholder: string
    options: readonly SelectOption<V>[]
    value: V | null
    onChange: (value: V | null) => void
    startIcon?: ReactNode
    isRequired?: boolean
    className?: string
}

// A fixed list of choices: HeroUI's Select with the app's field styling, typed by option value.
export function OptionSelect<V extends string>({
    label,
    placeholder,
    options,
    value,
    onChange,
    startIcon,
    isRequired,
    className,
}: OptionSelectProps<V>) {
    const handleChange = (key: Key | null) => onChange(options.find((option) => option.value === key)?.value ?? null)

    return (
        <Select
            aria-label={label}
            placeholder={placeholder}
            value={value}
            onChange={handleChange}
            isRequired={isRequired}
            className={cn('w-full', className)}
        >
            <Select.Trigger className="flex min-h-10 w-full items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 text-left text-sm text-white shadow-none transition-colors [--focus:var(--color-brand-500)] data-[hovered=true]:border-white/10">
                {startIcon && <span className="flex-shrink-0 text-white/60">{startIcon}</span>}
                <Select.Value className="min-w-0 flex-1 truncate text-sm text-current data-[placeholder=true]:text-white/50" />
                <Select.Indicator className="text-white/50" />
            </Select.Trigger>
            <Select.Popover className="rounded-2xl border border-white/10 bg-pb-graymid p-2 shadow-2xl [--focus:var(--color-brand-500)]">
                <ListBox className="max-h-72 overflow-y-auto">
                    {options.map((option) => (
                        <ListBox.Item
                            key={option.value}
                            id={option.value}
                            textValue={option.label}
                            className="mb-1 gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-white/85 last:mb-0 data-[focused=true]:bg-white/5 data-[hovered=true]:bg-white/5 data-[selected=true]:bg-brand-500/20 data-[selected=true]:text-white"
                        >
                            {({ isSelected }) => (
                                <>
                                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                                    {isSelected && <Check className="h-4 w-4 text-brand-400" aria-hidden="true" />}
                                </>
                            )}
                        </ListBox.Item>
                    ))}
                </ListBox>
            </Select.Popover>
        </Select>
    )
}
