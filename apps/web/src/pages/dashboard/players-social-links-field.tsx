import { dashboardInputClass, dashboardLabelClass } from '@/components/dashboard-ui.tsx'
import type { PlayerFormState } from '@/pages/dashboard/players-form.ts'

const SOCIAL_PLATFORM_OPTIONS = [
    'TWITCH',
    'TWITTER',
    'INSTAGRAM',
    'FACEBOOK',
    'YOUTUBE',
    'DISCORD',
    'LEAGUEPEDIA',
    'REDDIT',
    'BLUESKY',
    'KICK',
    'THREADS',
    'LINKEDIN',
    'WEIBO',
    'TIKTOK',
    'WEBSITE',
    'SOOP',
    'CHZZK',
    'STREAM',
]

type SocialLinks = PlayerFormState['socialLinks']

interface PlayerSocialLinksFieldProps {
    socialLinks: SocialLinks
    onChange: (socialLinks: SocialLinks) => void
}

export function PlayerSocialLinksField({ socialLinks, onChange }: PlayerSocialLinksFieldProps) {
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <label className={dashboardLabelClass}>Social Links</label>
                <button
                    type="button"
                    onClick={() => onChange([...socialLinks, { platform: '', link: '' }])}
                    className="text-xs font-semibold text-brand-500"
                >
                    Add Link
                </button>
            </div>
            <div className="space-y-2">
                {socialLinks.map((entry, index) => (
                    <div key={index} className="grid gap-2 lg:grid-cols-[180px_minmax(0,1fr)_auto]">
                        <select
                            required={entry.link.trim() !== ''}
                            className={dashboardInputClass}
                            value={entry.platform}
                            onChange={(e) => {
                                const next = [...socialLinks]
                                next[index] = { ...entry, platform: e.target.value }
                                onChange(next)
                            }}
                        >
                            <option value="">Select platform</option>
                            {SOCIAL_PLATFORM_OPTIONS.map((platform) => (
                                <option key={platform} value={platform}>
                                    {platform}
                                </option>
                            ))}
                        </select>
                        <input
                            required={entry.platform !== ''}
                            type="url"
                            className={dashboardInputClass}
                            placeholder="https://..."
                            value={entry.link}
                            onChange={(e) => {
                                const next = [...socialLinks]
                                next[index] = { ...entry, link: e.target.value }
                                onChange(next)
                            }}
                        />
                        <button
                            type="button"
                            onClick={() => onChange(socialLinks.filter((_, itemIndex) => itemIndex !== index))}
                            className="inline-flex h-10 items-center justify-center rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/60 transition-colors hover:text-white"
                        >
                            Remove
                        </button>
                    </div>
                ))}
            </div>
        </div>
    )
}
