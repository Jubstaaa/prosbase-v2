import ReactCountryFlag from 'react-country-flag'
import { Tooltip } from '@heroui/react'
import { Globe } from 'lucide-react'
import { cn } from '@/lib/utils.ts'

interface FlagProps {
    code?: string | null
    className?: string
}

export function Flag({ code, className }: FlagProps) {
    if (!code) {
        return (
            <Tooltip delay={200}>
                <Tooltip.Trigger>
                    <div
                        aria-label="Unknown country"
                        className={cn(
                            'inline-flex items-center justify-center overflow-hidden rounded-sm flex-shrink-0 shadow-sm border border-white/5 bg-white/5 text-white/40',
                            className,
                        )}
                    >
                        <Globe className="h-3/4 w-3/4" />
                    </div>
                </Tooltip.Trigger>
                <Tooltip.Content>Unknown country</Tooltip.Content>
            </Tooltip>
        )
    }

    return (
        <div
            className={cn(
                'inline-flex items-center justify-center overflow-hidden rounded-sm flex-shrink-0 shadow-sm border border-white/5',
                className,
            )}
        >
            <ReactCountryFlag
                countryCode={code.toUpperCase()}
                svg
                style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                }}
                title={code.toUpperCase()}
            />
        </div>
    )
}
