import { hasSocialIcon, SocialIcon } from './icons.tsx'

interface SocialLink {
    id?: number
    platform: string
    link: string
}

interface SocialLinksProps {
    links: SocialLink[]
}

export function SocialLinks({ links }: SocialLinksProps) {
    const visibleLinks = links?.filter((link) => hasSocialIcon(link.platform)) ?? []
    if (visibleLinks.length === 0) return null

    return (
        <div className="w-fit inline-flex w-auto max-w-full items-center gap-2 rounded-xl bg-pb-graylight px-2 py-2">
            {visibleLinks.map((link, i) => (
                <div
                    key={link.id ?? i}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/5 bg-pb-graydark/35"
                >
                    <SocialIcon
                        platform={link.platform}
                        link={link.link}
                    />
                </div>
            ))}
        </div>
    )
}
