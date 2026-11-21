import { useCallback, useSyncExternalStore } from 'react'
import * as z from 'zod/mini'

// Each choice falls back on its own, so a value saved by an older version or edited by hand
// costs only that choice, not the whole set.
const prefsSchema = z.object({
    hideScores: z.catch(z.boolean(), false),
    sound: z.catch(z.boolean(), false),
    // A bad entry costs only that entry, not the whole list of followed teams.
    followedTeams: z.catch(
        z.pipe(
            z.array(z.unknown()),
            z.transform((teams) => teams.filter((team): team is string => typeof team === 'string')),
        ),
        [],
    ),
    mediaLanguage: z.catch(z.nullable(z.string()), null),
})

type EsportsPrefs = z.output<typeof prefsSchema>

const STORAGE_KEY = 'prosbase:esports-prefs'
const DEFAULTS: EsportsPrefs = { hideScores: false, sound: false, followedTeams: [], mediaLanguage: null }

export function parseEsportsPrefs(raw: string | null): EsportsPrefs {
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

function load(): EsportsPrefs {
    try {
        return parseEsportsPrefs(localStorage.getItem(STORAGE_KEY))
    } catch {
        // Blocked storage: the defaults are a full set of choices.
        return DEFAULTS
    }
}

function read() {
    current ??= load()
    return current
}

function update(patch: Partial<EsportsPrefs>) {
    current = { ...read(), ...patch }
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
    } catch {
        // Private mode or blocked storage: the choice still holds for this tab.
    }
    listeners.forEach((listener) => listener())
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

export function useEsportsPrefs() {
    const prefs = useSyncExternalStore(subscribe, read, () => DEFAULTS)

    const setHideScores = useCallback((hideScores: boolean) => update({ hideScores }), [])
    const setSound = useCallback((sound: boolean) => update({ sound }), [])
    const setMediaLanguage = useCallback((mediaLanguage: string | null) => update({ mediaLanguage }), [])
    const toggleFollow = useCallback((teamKey: string) => {
        const followed = read().followedTeams
        update({
            followedTeams: followed.includes(teamKey) ? followed.filter((key) => key !== teamKey) : [...followed, teamKey],
        })
    }, [])

    return { ...prefs, setHideScores, setSound, setMediaLanguage, toggleFollow }
}
