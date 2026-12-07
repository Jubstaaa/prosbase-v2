import type { RouteMeta } from '@prosbase/shared/api'

import { useEffect, useState } from 'react'

import { heroImage } from '@/lib/document-meta.ts'
import { firstContentfulPaint } from '@/lib/server-shell.ts'

const SHELL_NAV = [
    { href: '/esports', label: 'Esports' },
    { href: '/probuilds', label: 'Pro Builds' },
    { href: '/pros', label: 'Pro Players' },
    { href: '/teams', label: 'Teams' },
    { href: '/leagues', label: 'Leagues' },
    { href: '/champions', label: 'Champions' },
    { href: '/streams', label: 'Streams' },
    { href: '/live', label: 'Live Games' },
    { href: '/pentakills', label: 'Pentakills' },
]

export function ServerShell({ meta }: { meta: RouteMeta }) {
    const [visible, setVisible] = useState(true)

    useEffect(() => {
        void firstContentfulPaint().then(() =>
            requestAnimationFrame(() => {
                setVisible(false)
            })
        )
    }, [])

    if (!visible || !meta.h1) return null

    const hero = heroImage(meta)
    const heroTag = hero && (
        <img
            alt=""
            className={hero.className}
            fetchPriority="high"
            height={hero.height}
            referrerPolicy="no-referrer"
            src={hero.url}
            width={hero.width}
        />
    )

    return (
        <div id="pb-shell" inert>
            {hero?.className === 'pb-shell-splash' && heroTag}
            <div className="pb-shell-body">
                {hero?.className === 'pb-shell-photo' && heroTag}
                <h1>{meta.h1}</h1>
                {meta.intro && <p>{meta.intro}</p>}
                <nav aria-label="Prosbase sections">
                    {SHELL_NAV.map(item => (
                        <a href={item.href} key={item.href}>
                            {item.label}
                        </a>
                    ))}
                </nav>
            </div>
        </div>
    )
}
