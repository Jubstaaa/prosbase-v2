import { useCallback } from 'react'
import { Star } from 'lucide-react'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { cn } from '@/lib/utils.ts'

interface EsportsFollowButtonProps {
    teamKey: string
    teamName: string
    className?: string
}

export function EsportsFollowButton({ teamKey, teamName, className }: EsportsFollowButtonProps) {
    const { followedTeams, toggleFollow } = useEsportsPrefs()
    const isFollowing = followedTeams.includes(teamKey)

    const handleToggle = useCallback(() => toggleFollow(teamKey), [teamKey, toggleFollow])

    return (
        <button
            type="button"
            aria-pressed={isFollowing}
            aria-label={isFollowing ? `Unfollow ${teamName}` : `Follow ${teamName}`}
            title={isFollowing ? `Unfollow ${teamName}` : `Follow ${teamName}`}
            className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors',
                isFollowing
                    ? 'border-yellow-400/40 bg-yellow-400/10 text-yellow-400'
                    : 'border-white/8 bg-pb-graylight text-white/50 hover:text-white',
                className,
            )}
            onClick={handleToggle}
        >
            <Star className={cn('h-4 w-4', isFollowing && 'fill-current')} />
        </button>
    )
}
