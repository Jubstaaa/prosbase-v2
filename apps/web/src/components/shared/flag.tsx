import { Globe } from 'lucide-react'
import ReactCountryFlag from 'react-country-flag'

import { cn } from '@/lib/cn.ts'

interface FlagProps {
    className?: string | undefined
    code?: null | string | undefined
}

export function Flag({ className, code }: FlagProps) {
    if (!code) {
        return (
            <div
                aria-label="Unknown country"
                className={cn(
                    'inline-flex items-center justify-center overflow-hidden rounded-sm flex-shrink-0 shadow-sm border border-white/5 bg-white/5 text-white/50',
                    className
                )}
                role="img"
                title="Unknown country">
                <Globe aria-hidden className="h-3/4 w-3/4" />
            </div>
        )
    }

    return (
        <div
            className={cn(
                'inline-flex items-center justify-center overflow-hidden rounded-sm flex-shrink-0 shadow-sm border border-white/5',
                className
            )}>
            <ReactCountryFlag
                countryCode={code.toUpperCase()}
                style={{
                    height: '100%',
                    objectFit: 'cover',
                    width: '100%',
                }}
                svg
                title={code.toUpperCase()}
            />
        </div>
    )
}
