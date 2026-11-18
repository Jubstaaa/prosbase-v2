import { useCallback, useState } from 'react'
import { Tooltip } from '@heroui/react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils.ts'

interface CopyButtonProps {
    value: string
    tooltip: string
    className?: string
    children: React.ReactNode
}

// Copies `value`, swaps the icon for a check and keeps the tooltip open on "Copied"
// for a moment; react-aria would otherwise close the tooltip on press.
export function CopyButton({ value, tooltip, className, children }: CopyButtonProps) {
    const [copied, setCopied] = useState(false)
    const [isTooltipOpen, setIsTooltipOpen] = useState(false)

    const handleCopy = useCallback(async () => {
        await navigator.clipboard.writeText(value)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
    }, [value])

    return (
        <Tooltip delay={200} isOpen={isTooltipOpen || copied} onOpenChange={setIsTooltipOpen}>
            <Tooltip.Trigger>
                <button type="button" aria-label={tooltip} onClick={handleCopy} className={cn('cursor-pointer', className)}>
                    {copied ? <Check className="w-4 h-4" /> : children}
                </button>
            </Tooltip.Trigger>
            <Tooltip.Content>{copied ? 'Copied' : tooltip}</Tooltip.Content>
        </Tooltip>
    )
}
