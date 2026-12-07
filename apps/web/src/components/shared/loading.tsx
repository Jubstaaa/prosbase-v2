import { Spinner } from '@/components/ui/spinner.tsx'

export function Loading() {
    return (
        <div className="flex items-center justify-center py-20">
            <Spinner className="size-8 text-brand-500" />
        </div>
    )
}
