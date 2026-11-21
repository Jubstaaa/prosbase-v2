import type { ReactNode, Ref } from 'react'
import { SearchField } from '@heroui/react'
import { cn } from '@/lib/cn.ts'

interface SearchInputProps {
    /** Accessible name; the placeholder is a hint, not a label. */
    label: string
    placeholder: string
    value: string
    onChange: (value: string) => void
    className?: string
    inputRef?: Ref<HTMLInputElement>
    /** Shown at the end of the field, e.g. a spinner while results load. */
    endContent?: ReactNode
}

export function SearchInput({ label, placeholder, value, onChange, className, inputRef, endContent }: SearchInputProps) {
    return (
        <SearchField aria-label={label} value={value} onChange={onChange} className={cn('flex-1', className)}>
            <SearchField.Group className="h-10 w-full rounded-xl border-white/5 bg-pb-graydark shadow-none transition-colors focus-within:border-brand-500/50 focus-within:ring-0 data-[hovered=true]:bg-pb-graydark">
                <SearchField.Input ref={inputRef} placeholder={placeholder} className="px-4 text-sm text-white placeholder:text-white/50" />
                {endContent && <span className="me-3 flex shrink-0 items-center text-white/30">{endContent}</span>}
            </SearchField.Group>
        </SearchField>
    )
}
