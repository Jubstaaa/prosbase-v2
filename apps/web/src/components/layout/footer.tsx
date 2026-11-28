import { Link } from 'react-router'

const FOUNDED_YEAR = 2024

export function Footer() {
    const currentYear = new Date().getFullYear()
    const yearRange =
        currentYear > FOUNDED_YEAR
            ? `${FOUNDED_YEAR}–${currentYear}`
            : `${FOUNDED_YEAR}`

    return (
        <footer className="w-full border-b border-t border-pb-grayhover bg-[#171717] text-xs text-pb-white p-4 md:px-8 md:py-12 sm:py-6 sm:px-8">
            <div className="flex flex-col gap-10 container w-full mx-auto">
                <div className="flex flex-row items-center justify-between">
                    <div className="flex items-center gap-2">
                        <span className="text-xl font-black text-white">
                            PROS<span className="text-brand-500">BASE</span>
                        </span>
                    </div>
                    <div className="flex flex-row gap-6 opacity-50">
                        <a
                            href="https://discord.gg/XUtyAqXe"
                            rel="noreferrer"
                            target="_blank">
                            Discord
                        </a>
                        <a
                            href="https://x.com/prosbase"
                            rel="noreferrer"
                            target="_blank">
                            Twitter
                        </a>
                        <a
                            href="https://instagram.com/prosbase_"
                            rel="noreferrer"
                            target="_blank">
                            Instagram
                        </a>
                    </div>
                </div>
                <div className="text-xs text-pb-white/60 leading-relaxed max-w-3xl">
                    PROSBASE isn’t endorsed by Riot Games and doesn’t reflect
                    the views or opinions of Riot Games or anyone officially
                    involved in producing or managing League of Legends. League
                    of Legends™ and Riot Games are trademarks or registered
                    trademarks of Riot Games, Inc.
                </div>
                <div className="text-xs text-pb-white/60">
                    Contact us at{' '}
                    <a
                        className="text-white hover:text-brand-500 transition-colors"
                        href="mailto:contact@prosbase.com">
                        contact@prosbase.com
                    </a>
                </div>
                <div className="h-[1px] bg-white/5" />
                <div className="flex flex-col md:flex-row md:items-center items-start md:justify-between justify-start md:gap-0 gap-6 text-xs text-pb-white/50 font-medium">
                    <div>
                        Copyright © {yearRange} TOGSEL-FZCO. All rights
                        reserved.
                    </div>
                    <div className="flex flex-row flex-wrap gap-x-10 gap-y-3 whitespace-nowrap underline underline-offset-4 decoration-white/10">
                        <Link to="/about">About</Link>
                        <Link to="/terms-of-service">Terms of Service</Link>
                        <Link to="/privacy-policy">Privacy Policy</Link>
                        <Link to="/cookies">Cookies</Link>
                    </div>
                </div>
            </div>
        </footer>
    )
}
