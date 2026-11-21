import { Button, Input } from '@heroui/react'
import { dashboardInputClass, dashboardLabelClass } from '@/components/dashboard-ui.tsx'
import { OptionSelect } from '@/components/option-select.tsx'
import type { PlayerFormState } from '@/pages/dashboard/players/players-form.ts'

const SOCIAL_PLATFORMS = [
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

const SOCIAL_PLATFORM_OPTIONS = SOCIAL_PLATFORMS.map((platform) => ({ value: platform, label: platform }))

type SocialLinks = PlayerFormState['socialLinks']

interface PlayerSocialLinksFieldProps {
    socialLinks: SocialLinks
    onChange: (socialLinks: SocialLinks) => void
}

export function PlayerSocialLinksField({ socialLinks, onChange }: PlayerSocialLinksFieldProps) {
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <span className={dashboardLabelClass}>Social Links</span>
                <Button
                    variant="ghost"
                    size="sm"
                    onPress={() => onChange([...socialLinks, { platform: '', link: '' }])}
                    className="h-auto min-w-0 bg-transparent p-0 text-xs font-semibold text-brand-500 data-[hovered=true]:bg-transparent"
                >
                    Add Link
                </Button>
            </div>
            <div className="space-y-2">
                {socialLinks.map((entry, index) => (
                    <div key={index} className="grid gap-2 lg:grid-cols-[180px_minmax(0,1fr)_auto]">
                        <OptionSelect
                            label={`Platform ${index + 1}`}
                            placeholder="Select platform"
                            isRequired={entry.link.trim() !== ''}
                            options={SOCIAL_PLATFORM_OPTIONS}
                            value={entry.platform || null}
                            onChange={(platform) => {
                                const next = [...socialLinks]
                                next[index] = { ...entry, platform: platform ?? '' }
                                onChange(next)
                            }}
                        />
                        <Input
                            aria-label={`Link ${index + 1}`}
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
                        <Button
                            variant="secondary"
                            onPress={() => onChange(socialLinks.filter((_, itemIndex) => itemIndex !== index))}
                            className="h-10 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/60 transition-colors data-[hovered=true]:bg-pb-graydark data-[hovered=true]:text-white"
                        >
                            Remove
                        </Button>
                    </div>
                ))}
            </div>
        </div>
    )
}
