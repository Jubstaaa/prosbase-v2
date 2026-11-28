import type { ReactNode, Ref } from 'react'

import { SearchField } from '@heroui/react'

import { cn } from '@/lib/cn.ts'

interface SearchInputProps {
    className?: string
    endContent?: ReactNode
    inputRef?: Ref<HTMLInputElement>
    label: string
    onChange: (value: string) => void
    placeholder: string

    value: string
}

export function SearchInput({
    className,
    endContent,
    inputRef,
    label,
    onChange,
    placeholder,
    value,
}: SearchInputProps) {
    return (
        <SearchField
            aria-label={label}
            className={cn('flex-1', className)}
            onChange={onChange}
            value={value}>
            <SearchField.Group className="h-10 w-full rounded-xl border-white/5 bg-pb-graydark shadow-none transition-colors focus-within:border-brand-500/50 focus-within:ring-0 data-[hovered=true]:bg-pb-graydark">
                <SearchField.Input
                    className="px-4 text-sm text-white placeholder:text-white/50"
                    placeholder={placeholder}
                    ref={inputRef}
                />
                {endContent && (
                    <span className="me-3 flex shrink-0 items-center text-white/30">
                        {endContent}
                    </span>
                )}
            </SearchField.Group>
        </SearchField>
    )
}
