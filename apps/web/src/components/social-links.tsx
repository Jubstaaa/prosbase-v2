import { SocialIcon } from './icons.tsx'

interface SocialLink {
    id?: number
    platform: string
    link: string
}

interface SocialLinksProps {
    links: SocialLink[]
}

export function SocialLinks({ links }: SocialLinksProps) {
    if (!links || links.length === 0) return null

    return (
        <div className="flex px-3 py-2 items-center gap-3 rounded-lg bg-pb-graylight">
            {links.map((link, i) => (
                <SocialIcon
                    key={link.id ?? i}
                    platform={link.platform}
                    link={link.link}
                />
            ))}
        </div>
    )
}
