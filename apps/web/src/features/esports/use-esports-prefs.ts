import { useCallback, useSyncExternalStore } from 'react'

interface EsportsPrefs {
    hideScores: boolean
    sound: boolean
    followedTeams: string[]
    mediaLanguage: string | null
}

const STORAGE_KEY = 'prosbase:esports-prefs'
const DEFAULTS: EsportsPrefs = { hideScores: false, sound: false, followedTeams: [], mediaLanguage: null }

const listeners = new Set<() => void>()
let current: EsportsPrefs | null = null

function load(): EsportsPrefs {
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<EsportsPrefs>) } : DEFAULTS
    } catch {
        // Blocked storage or a value mangled by hand: the defaults are a full set of choices.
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
