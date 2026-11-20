import ReactCountryFlag from 'react-country-flag'
import { Globe } from 'lucide-react'
import { cn } from '@/lib/utils.ts'

interface FlagProps {
    code?: string | null
    className?: string
}

export function Flag({ code, className }: FlagProps) {
    if (!code) {
        return (
            // A static marker, so a native title rather than a tooltip trigger, which would add a
            // focusable role="button" inside the links and options that show flags.
            <div
                role="img"
                aria-label="Unknown country"
                title="Unknown country"
                className={cn(
                    'inline-flex items-center justify-center overflow-hidden rounded-sm flex-shrink-0 shadow-sm border border-white/5 bg-white/5 text-white/50',
                    className,
                )}
            >
                <Globe className="h-3/4 w-3/4" aria-hidden />
            </div>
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
