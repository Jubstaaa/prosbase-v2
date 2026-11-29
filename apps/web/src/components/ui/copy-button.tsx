import { Tooltip } from '@heroui/react'
import { Check } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from 'react-aria-components'

import { cn } from '@/lib/cn.ts'

interface CopyButtonProps {
    children: React.ReactNode
    className?: string
    tooltip: string
    value: string
}

export function CopyButton({
    children,
    className,
    tooltip,
    value,
}: CopyButtonProps) {
    const [copied, setCopied] = useState(false)
    const [isTooltipOpen, setIsTooltipOpen] = useState(false)

    const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

    useEffect(
        () => () => {
            clearTimeout(resetTimer.current)
        },
        []
    )

    const handleCopy = useCallback(async () => {
        try {
            await navigator.clipboard.writeText(value)
        } catch (error) {
            console.warn('Copy to clipboard failed', error)
            return
        }
        setCopied(true)
        clearTimeout(resetTimer.current)
        resetTimer.current = setTimeout(() => {
            setCopied(false)
        }, 1500)
    }, [value])

    return (
        <Tooltip
            delay={200}
            isOpen={isTooltipOpen || copied}
            onOpenChange={setIsTooltipOpen}>
            <Button
                aria-label={tooltip}
                className={cn('cursor-pointer', className)}
                onPress={() => void handleCopy()}>
                {copied ? <Check className="w-4 h-4" /> : children}
            </Button>
            <Tooltip.Content>{copied ? 'Copied' : tooltip}</Tooltip.Content>
        </Tooltip>
    )
}
