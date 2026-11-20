import { useCallback, useEffect, useRef, useState } from 'react'
import { Tooltip } from '@heroui/react'
import { Button } from 'react-aria-components'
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

    const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

    useEffect(() => () => clearTimeout(resetTimer.current), [])

    const handleCopy = useCallback(async () => {
        try {
            await navigator.clipboard.writeText(value)
        } catch (error) {
            // Rejects on an insecure origin or when the permission is denied; the missing
            // "Copied" confirmation is the feedback, there is nothing else to recover.
            console.warn('Copy to clipboard failed', error)
            return
        }
        setCopied(true)
        clearTimeout(resetTimer.current)
        resetTimer.current = setTimeout(() => setCopied(false), 1500)
    }, [value])

    return (
        // An unstyled react-aria Button is the tooltip's trigger itself: Tooltip.Trigger would wrap
        // it in a second focusable role="button", two tab stops for one control. Not HeroUI's Button:
        // it always applies its .button base (height, padding, radius, press scale, a fixed size on
        // child SVGs) that this caller-styled icon would have to undo piece by piece.
        <Tooltip delay={200} isOpen={isTooltipOpen || copied} onOpenChange={setIsTooltipOpen}>
            <Button aria-label={tooltip} onPress={() => void handleCopy()} className={cn('cursor-pointer', className)}>
                {copied ? <Check className="w-4 h-4" /> : children}
            </Button>
            <Tooltip.Content>{copied ? 'Copied' : tooltip}</Tooltip.Content>
        </Tooltip>
    )
}
