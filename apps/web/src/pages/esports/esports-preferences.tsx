import { useCallback, useEffect } from 'react'
import { Eye, EyeOff, Volume2, VolumeX } from 'lucide-react'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { unlockAudio } from '@/features/esports/esports.ts'
import { cn } from '@/lib/utils.ts'
import type { EsportsPreferencesProps } from '@/features/esports/esports.types.ts'

const TOGGLE_CLASS = 'flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-bold transition-colors'
const ON_CLASS = 'border-brand-500/40 bg-brand-500/15 text-white'
const OFF_CLASS = 'border-white/8 bg-pb-graylight text-white/50 hover:text-white'

export function EsportsPreferences({ showSound = false }: EsportsPreferencesProps) {
    const { hideScores, sound, setHideScores, setSound } = useEsportsPrefs()

    const handleToggleScores = useCallback(() => setHideScores(!hideScores), [hideScores, setHideScores])
    const handleToggleSound = useCallback(() => {
        if (!sound) unlockAudio()
        setSound(!sound)
    }, [sound, setSound])

    // Sound saved as on from an earlier visit still needs a gesture on this page to start.
    useEffect(() => {
        if (!showSound || !sound) return
        window.addEventListener('pointerdown', unlockAudio, { once: true })
        window.addEventListener('keydown', unlockAudio, { once: true })
        return () => {
            window.removeEventListener('pointerdown', unlockAudio)
            window.removeEventListener('keydown', unlockAudio)
        }
    }, [showSound, sound])

    return (
        <div className="flex items-center gap-2">
            <button
                type="button"
                aria-pressed={hideScores}
                className={cn(TOGGLE_CLASS, hideScores ? ON_CLASS : OFF_CLASS)}
                onClick={handleToggleScores}
            >
                {hideScores ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {hideScores ? 'Scores hidden' : 'Hide scores'}
            </button>
            {showSound && (
                <button
                    type="button"
                    disabled={hideScores}
                    aria-pressed={sound && !hideScores}
                    aria-label={sound ? 'Turn match sounds off' : 'Turn match sounds on'}
                    title={hideScores ? 'Sounds are off while scores are hidden' : 'Chime on kills, towers, dragons and barons'}
                    className={cn(
                        TOGGLE_CLASS,
                        sound && !hideScores ? ON_CLASS : OFF_CLASS,
                        'disabled:cursor-not-allowed disabled:opacity-40',
                    )}
                    onClick={handleToggleSound}
                >
                    {sound && !hideScores ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                    Sound
                </button>
            )}
        </div>
    )
}
