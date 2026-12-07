import type { PlayerFormState } from '@/pages/dashboard/players/players-form.ts'

import { OptionSelect } from '@/components/filters/option-select.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import {
    dashboardInputClass,
    dashboardLabelClass,
} from '@/features/dashboard/dashboard-ui.tsx'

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

const SOCIAL_PLATFORM_OPTIONS = SOCIAL_PLATFORMS.map(platform => ({
    label: platform,
    value: platform,
}))

interface PlayerSocialLinksFieldProps {
    onChange: (socialLinks: SocialLinks) => void
    socialLinks: SocialLinks
}

type SocialLinks = PlayerFormState['socialLinks']

export function PlayerSocialLinksField({
    onChange,
    socialLinks,
}: PlayerSocialLinksFieldProps) {
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <span className={dashboardLabelClass}>Social Links</span>
                <Button
                    className="h-auto min-w-0 bg-transparent p-0 text-xs font-semibold text-brand-500 hover:bg-transparent"
                    onClick={() => {
                        onChange([...socialLinks, { link: '', platform: '' }])
                    }}
                    size="sm"
                    type="button"
                    variant="ghost">
                    Add Link
                </Button>
            </div>
            <div className="space-y-2">
                {socialLinks.map((entry, index) => (
                    <div
                        className="grid gap-2 lg:grid-cols-[180px_minmax(0,1fr)_auto]"
                        key={index}>
                        <OptionSelect
                            isRequired={entry.link.trim() !== ''}
                            label={`Platform ${index + 1}`}
                            onChange={platform => {
                                const next = [...socialLinks]
                                next[index] = {
                                    ...entry,
                                    platform: platform ?? '',
                                }
                                onChange(next)
                            }}
                            options={SOCIAL_PLATFORM_OPTIONS}
                            placeholder="Select platform"
                            value={entry.platform || null}
                        />
                        <Input
                            aria-label={`Link ${index + 1}`}
                            className={dashboardInputClass}
                            onChange={e => {
                                const next = [...socialLinks]
                                next[index] = { ...entry, link: e.target.value }
                                onChange(next)
                            }}
                            placeholder="https://..."
                            required={entry.platform !== ''}
                            type="url"
                            value={entry.link}
                        />
                        <Button
                            className="h-10 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/60 transition-colors hover:bg-pb-graydark hover:text-white"
                            onClick={() => {
                                onChange(
                                    socialLinks.filter(
                                        (_, itemIndex) => itemIndex !== index
                                    )
                                )
                            }}
                            type="button"
                            variant="secondary">
                            Remove
                        </Button>
                    </div>
                ))}
            </div>
        </div>
    )
}
