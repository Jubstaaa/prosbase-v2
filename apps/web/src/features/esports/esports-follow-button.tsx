import { Star } from 'lucide-react'
import { useCallback } from 'react'

import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { cn } from '@/lib/cn.ts'

interface EsportsFollowButtonProps {
    className?: string
    teamKey: string
    teamName: string
}

export function EsportsFollowButton({
    className,
    teamKey,
    teamName,
}: EsportsFollowButtonProps) {
    const { followedTeams, toggleFollow } = useEsportsPrefs()
    const isFollowing = followedTeams.includes(teamKey)

    const handleToggle = useCallback(() => {
        toggleFollow(teamKey)
    }, [teamKey, toggleFollow])

    return (
        <button
            aria-label={
                isFollowing ? `Unfollow ${teamName}` : `Follow ${teamName}`
            }
            aria-pressed={isFollowing}
            className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors',
                isFollowing
                    ? 'border-yellow-400/40 bg-yellow-400/10 text-yellow-400'
                    : 'border-white/8 bg-pb-graylight text-white/50 hover:text-white',
                className
            )}
            onClick={handleToggle}
            title={isFollowing ? `Unfollow ${teamName}` : `Follow ${teamName}`}
            type="button">
            <Star className={cn('h-4 w-4', isFollowing && 'fill-current')} />
        </button>
    )
}
