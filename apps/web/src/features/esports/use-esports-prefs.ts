import { useCallback, useSyncExternalStore } from 'react'
import * as z from 'zod/mini'

const prefsSchema = z.object({
    followedTeams: z.catch(
        z.pipe(
            z.array(z.unknown()),
            z.transform(teams =>
                teams.filter((team): team is string => typeof team === 'string')
            )
        ),
        []
    ),
    hideScores: z.catch(z.boolean(), false),
    mediaLanguage: z.catch(z.nullable(z.string()), null),
    sound: z.catch(z.boolean(), false),
})

type EsportsPrefs = z.output<typeof prefsSchema>

const STORAGE_KEY = 'prosbase:esports-prefs'
const DEFAULTS: EsportsPrefs = {
    followedTeams: [],
    hideScores: false,
    mediaLanguage: null,
    sound: false,
}

export function parseEsportsPrefs(raw: null | string): EsportsPrefs {
    if (raw === null) return DEFAULTS
    let saved: unknown
    try {
        saved = JSON.parse(raw)
    } catch {
        return DEFAULTS
    }
    const parsed = prefsSchema.safeParse(saved)
    return parsed.success ? parsed.data : DEFAULTS
}

const listeners = new Set<() => void>()
let current: EsportsPrefs | null = null

export function useEsportsPrefs() {
    const prefs = useSyncExternalStore(subscribe, read, () => DEFAULTS)

    const setHideScores = useCallback((hideScores: boolean) => {
        update({ hideScores })
    }, [])
    const setSound = useCallback((sound: boolean) => {
        update({ sound })
    }, [])
    const setMediaLanguage = useCallback((mediaLanguage: null | string) => {
        update({ mediaLanguage })
    }, [])
    const toggleFollow = useCallback((teamKey: string) => {
        const followed = read().followedTeams
        update({
            followedTeams: followed.includes(teamKey)
                ? followed.filter(key => key !== teamKey)
                : [...followed, teamKey],
        })
    }, [])

    return { ...prefs, setHideScores, setMediaLanguage, setSound, toggleFollow }
}

function load(): EsportsPrefs {
    try {
        return parseEsportsPrefs(localStorage.getItem(STORAGE_KEY))
    } catch {
        return DEFAULTS
    }
}

function read() {
    current ??= load()
    return current
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    const onStorage = (event: StorageEvent) => {
        if (event.key !== STORAGE_KEY) return
        current = load()
        listener()
    }
    window.addEventListener('storage', onStorage)
    return () => {
        listeners.delete(listener)
        window.removeEventListener('storage', onStorage)
    }
}

function update(patch: Partial<EsportsPrefs>) {
    current = { ...read(), ...patch }
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
    } catch {}
    listeners.forEach(listener => {
        listener()
    })
}
