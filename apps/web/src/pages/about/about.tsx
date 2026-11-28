import { Link } from 'react-router'

const SOURCES = [
    {
        name: 'Riot Games API',
        provides:
            'Solo queue accounts, ranks, LP, match history, item builds, runes and live games.',
        refresh:
            'Ranks and LP refresh continuously; leaderboards recompute every 5 minutes and match history is collected every 10 minutes.',
    },
    {
        name: 'Leaguepedia (Fandom)',
        provides:
            'Professional players, teams, leagues, rosters and per-tournament scoreboard statistics going back to 2013.',
        refresh:
            'Player, team and league records sync daily. Tournament scoreboards sync every 6 hours.',
    },
    {
        name: 'Twitch API',
        provides:
            'Which tracked players are streaming, their channel and viewer count.',
        refresh: 'Every 2 minutes.',
    },
]

export function AboutPage() {
    return (
        <div className="container mx-auto max-w-4xl px-4 py-12">
            <h1 className="mb-3 text-4xl font-bold">How Prosbase Works</h1>
            <p className="mb-10 max-w-2xl text-sm leading-relaxed text-white/50">
                Prosbase tracks professional League of Legends players outside
                of stage games — the accounts they climb on, the builds they run
                and the games they are in right now.
            </p>

            <div className="flex flex-col gap-10 text-sm leading-relaxed text-white/70">
                <Section title="Where the data comes from">
                    <div className="flex flex-col gap-3">
                        {SOURCES.map(source => (
                            <div
                                className="rounded-xl border border-white/5 bg-pb-graymid p-4"
                                key={source.name}>
                                <p className="text-[13px] font-bold text-white">
                                    {source.name}
                                </p>
                                <p className="mt-1 text-[13px]">
                                    {source.provides}
                                </p>
                                <p className="mt-2 text-xs text-white/50">
                                    {source.refresh}
                                </p>
                            </div>
                        ))}
                    </div>
                </Section>

                <Section title="How accounts are matched to players">
                    <p>
                        A professional player is not linked to a solo queue
                        account automatically. Accounts are matched by hand and
                        reviewed before they appear on a profile, because a
                        wrong match would attribute someone else&apos;s games,
                        rank and builds to a pro.
                    </p>
                    <p>
                        Accounts we track at high elo that are not yet matched
                        to a player appear under{' '}
                        <Link
                            className="text-brand-500 underline underline-offset-2 decoration-brand-500/60 hover:decoration-brand-500"
                            to="/ghosts">
                            Ghost Players
                        </Link>{' '}
                        — they are candidates, not confirmed pros.
                    </p>
                </Section>

                <Section title="What the numbers mean">
                    <ul className="ml-2 list-disc space-y-1.5">
                        <li>
                            <span className="font-medium text-white">
                                LP and rank
                            </span>{' '}
                            come from the player&apos;s tracked solo queue
                            accounts, not from stage play.
                        </li>
                        <li>
                            <span className="font-medium text-white">
                                Pro builds
                            </span>{' '}
                            are the items, runes and skill orders from their
                            most recent solo queue games.
                        </li>
                        <li>
                            <span className="font-medium text-white">
                                Champion stats
                            </span>{' '}
                            on a player profile come from official tournament
                            scoreboards, which is a different dataset from solo
                            queue.
                        </li>
                        <li>
                            <span className="font-medium text-white">
                                Most played champions
                            </span>{' '}
                            on the home page counts pro solo queue games over
                            the last 3 days.
                        </li>
                    </ul>
                </Section>

                <Section title="Historical records">
                    <p>
                        Tournament data reaches back to 2013, so a profile can
                        contain results from a period when the player was on a
                        different team — or before they retired. Records are
                        kept rather than deleted, and retired players and
                        disbanded teams are labelled as such where they appear.
                    </p>
                </Section>

                <Section title="Reporting incorrect data">
                    <p>
                        If an account is matched to the wrong player, a roster
                        is out of date, or a statistic looks wrong, email{' '}
                        <a
                            className="text-brand-500 underline underline-offset-2 decoration-brand-500/60 hover:decoration-brand-500"
                            href="mailto:contact@prosbase.com">
                            contact@prosbase.com
                        </a>{' '}
                        with a link to the page. Corrections to player, team and
                        league records also propagate from Leaguepedia on the
                        next sync.
                    </p>
                </Section>

                <Section title="Affiliation">
                    <p>
                        Prosbase is not endorsed by Riot Games and does not
                        reflect the views or opinions of Riot Games or anyone
                        officially involved in producing or managing League of
                        Legends. League of Legends™ and Riot Games are
                        trademarks or registered trademarks of Riot Games, Inc.
                    </p>
                </Section>
            </div>
        </div>
    )
}

function Section({
    children,
    title,
}: {
    children: React.ReactNode
    title: string
}) {
    return (
        <section className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold text-white">{title}</h2>
            {children}
        </section>
    )
}
