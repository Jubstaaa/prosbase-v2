import ReactCountryFlag from 'react-country-flag'
import { cn } from '@/lib/utils.ts'

interface FlagProps {
    code?: string | null
    className?: string
}

export function Flag({ code, className }: FlagProps) {
    if (!code) {
        return (
            <div className={cn("inline-flex items-center justify-center overflow-hidden rounded-sm flex-shrink-0 shadow-sm border border-white/5 bg-white/5", className)} />
        )
    }

    return (
        <div className={cn("inline-flex items-center justify-center overflow-hidden rounded-sm flex-shrink-0 shadow-sm border border-white/5", className)}>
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
