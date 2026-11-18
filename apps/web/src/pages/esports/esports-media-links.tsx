import { useMemo } from 'react'
import { Languages } from 'lucide-react'
import { AsyncSelect } from '@/components/async-select.tsx'
import { useEsportsPrefs } from '@/hooks/use-esports-prefs.ts'
import type { EsportsMedia } from '@prosbase/types'
import type { EsportsMediaLinksProps } from './esports.types.ts'

// Responses cached before languages were split out only carry the locale.
const languageOf = (item: EsportsMedia) => item.language ?? item.locale.split('-')[0]

export function EsportsMediaLinks({ title, media }: EsportsMediaLinksProps) {
    const { mediaLanguage, setMediaLanguage } = useEsportsPrefs()

    const languages = useMemo(() => {
        const byCode = new Map<string, string>()
        for (const item of media) {
            const code = languageOf(item)
            if (!byCode.has(code)) byCode.set(code, item.languageName ?? item.locale)
        }
        return [...byCode].map(([value, label]) => ({ value, label }))
            .sort((a, b) => a.label.localeCompare(b.label))
    }, [media])

    const selected = useMemo(() => {
        const available = new Set(languages.map((option) => option.value))
        const browser = typeof navigator === 'undefined' ? null : navigator.language.split('-')[0]
        return [mediaLanguage, browser, 'en'].find((code) => code && available.has(code)) ?? languages[0]?.value ?? null
    }, [languages, mediaLanguage])

    const links = media.filter((item) => languageOf(item) === selected)

    if (media.length === 0) return null

    return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-black uppercase tracking-[0.15em] text-white/40">{title}</span>
            {languages.length > 1 && (
                <AsyncSelect
                    queryKey={`esports-media-languages:${languages.map((option) => option.value).join(',')}`}
                    placeholder="Language"
                    value={selected}
                    selectedOptions={languages.filter((option) => option.value === selected)}
                    onChange={(value) => setMediaLanguage(typeof value === 'string' ? value : null)}
                    startIcon={<Languages className="h-4 w-4" />}
                    className="w-48"
                    loadOptions={async ({ search }) => ({
                        data: languages.filter((option) => option.label.toLowerCase().includes(search.toLowerCase())),
                    })}
                />
            )}
            {links.map((item) => (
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
