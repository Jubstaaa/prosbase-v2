import type { ReactNode, Ref } from 'react'

import { cn } from 'cn'

import {
    InputGroup,
    InputGroupAddon,
    InputGroupInput,
} from '@/components/ui/input-group.tsx'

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
        <InputGroup
            className={cn(
                'h-10 flex-1 rounded-xl border-white/5 bg-pb-graydark shadow-none transition-colors has-[[data-slot=input-group-control]:focus-visible]:border-brand-500/50 has-[[data-slot=input-group-control]:focus-visible]:ring-0 dark:bg-pb-graydark',
                className
            )}>
            <InputGroupInput
                aria-label={label}
                className="px-4 text-sm text-white placeholder:text-white/50"
                onChange={event => {
                    onChange(event.target.value)
                }}
                placeholder={placeholder}
                ref={inputRef}
                type="search"
                value={value}
            />
            {endContent && (
                <InputGroupAddon
                    align="inline-end"
                    className="me-1 text-white/30">
                    {endContent}
                </InputGroupAddon>
            )}
        </InputGroup>
    )
}
