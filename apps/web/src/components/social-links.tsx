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
        <div className="flex w-full items-center rounded-lg bg-pb-graylight px-3 py-2">
            {links.map((link, i) => (
                <div
                    key={link.id ?? i}
                    className="flex flex-1 items-center justify-center border-r border-white/5 last:border-r-0"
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
