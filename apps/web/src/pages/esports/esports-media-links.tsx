import type { EsportsMedia } from '@prosbase/shared/esports'

import { Languages } from 'lucide-react'
import { useMemo } from 'react'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'

interface EsportsMediaLinksProps {
    media: EsportsMedia[]
    title: string
}

const languageOf = (item: EsportsMedia) => item.language

export function EsportsMediaLinks({ media, title }: EsportsMediaLinksProps) {
    const { mediaLanguage, setMediaLanguage } = useEsportsPrefs()

    const languages = useMemo(() => {
        const byCode = new Map<string, string>()
        for (const item of media) {
            const code = languageOf(item)
            if (!byCode.has(code)) byCode.set(code, item.languageName)
        }
        return [...byCode]
            .map(([value, label]) => ({ label, value }))
            .sort((a, b) => a.label.localeCompare(b.label))
    }, [media])

    const selected = useMemo(() => {
        const available = new Set(languages.map(option => option.value))
        const browser =
            typeof navigator === 'undefined'
                ? null
                : navigator.language.split('-')[0]
        return (
            [mediaLanguage, browser, 'en'].find(
                code => code && available.has(code)
            ) ??
            languages[0]?.value ??
            null
        )
    }, [languages, mediaLanguage])

    const links = media.filter(item => languageOf(item) === selected)

    if (media.length === 0) return null

    return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-black uppercase tracking-[0.15em] text-white/50">
                {title}
            </span>
            {languages.length > 1 && (
                <AsyncSelect
                    className="w-48"
                    loadOptions={({ search }) => ({
                        data: languages.filter(option =>
                            option.label
                                .toLowerCase()
                                .includes(search.toLowerCase())
                        ),
                    })}
                    onChange={value => {
                        setMediaLanguage(
                            typeof value === 'string' ? value : null
                        )
                    }}
                    placeholder="Language"
                    queryKey={['options', 'esports-media-languages', languages]}
                    selectedOptions={languages.filter(
                        option => option.value === selected
                    )}
                    startIcon={<Languages className="h-4 w-4" />}
                    value={selected}
                />
            )}
            {links.map(item => (
                <a
                    className="rounded-full border border-white/8 bg-pb-graylight px-3.5 py-1.5 text-xs font-semibold text-white/75 transition-colors hover:border-brand-500/40 hover:text-white"
                    href={item.url}
                    key={item.url}
                    rel="noreferrer"
                    target="_blank">
                    {item.label}
                </a>
            ))}
        </div>
    )
}
