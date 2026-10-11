import type { EsportsMediaLinksProps } from './esports.types.ts'

export function EsportsMediaLinks({ title, media }: EsportsMediaLinksProps) {
    if (media.length === 0) return null

    return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-black uppercase tracking-[0.15em] text-white/40">{title}</span>
            {media.map((item) => (
                <a
                    key={item.url}
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-white/8 bg-pb-graylight px-3.5 py-1.5 text-xs font-semibold text-white/75 transition-colors hover:border-brand-500/40 hover:text-white"
                >
                    {item.label}
                </a>
            ))}
        </div>
    )
}
