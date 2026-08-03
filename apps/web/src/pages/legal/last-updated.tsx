interface LastUpdatedProps {
    date: string
}

export function LastUpdated({ date }: LastUpdatedProps) {
    return (
        <p className="-mt-6 mb-8 text-xs text-white/40">
            Last updated: <time>{date}</time>
        </p>
    )
}
