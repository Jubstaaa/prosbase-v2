import type {
    OverlayActiveGame,
    OverlayPoll,
    OverlayPollOption,
} from '@prosbase/shared/esports'

import { CDN_URL } from '@/lib/images.ts'

import type { Champions } from './overlay-types.ts'

import { AutoScrollList } from './auto-scroll-list.tsx'
import { PlayerRow } from './player-row.tsx'

export function PollView({
    champions,
    games,
    poll,
}: {
    champions: Champions
    games: OverlayActiveGame[]
    poll: OverlayPoll
}) {
    const maxVoteItem = poll.options.reduce<OverlayPollOption | undefined>(
        (max, o) => (max && max.votes >= o.votes ? max : o),
        undefined
    )
    const isEnded = poll.status === 'ended'
    const visibleOptions = poll.options.slice(0, 4)

    const leftOptions = visibleOptions.slice(0, 2)
    const rightOptions = visibleOptions.slice(2, 4)

    return (
        <div
            className="w-full h-screen flex flex-col justify-end text-[#fafafa] overflow-hidden"
            style={{
                background: 'transparent',
                fontFamily: "'Public Sans', sans-serif",
                lineHeight: 1,
            }}>
            <div className="flex min-h-[288px] border-t-4 border-[#8236E1] rounded-t-lg bg-[#121212] overflow-hidden">
                <div className="w-[690px] shrink-0 grid grid-cols-2 gap-2 p-3 pb-0 border-r border-r-[#212121]">
                    {leftOptions.map(match => (
                        <MatchCard
                            champions={champions}
                            game={games[match.index - 1]}
                            key={match.index}
                            match={match}
                        />
                    ))}
                </div>

                <div className="w-[540px] shrink-0 flex flex-col items-center justify-center gap-5 p-4">
                    <div className="flex flex-col items-center gap-4">
                        <img
                            alt=""
                            className="w-auto h-10 object-contain"
                            src={`${CDN_URL}/web/Logo.svg`}
                        />
                        <div className="text-[13px] text-[#fafafa]/80">
                            Games are being played on{' '}
                            <span className="text-[#A560FB] font-semibold">
                                EUW
                            </span>{' '}
                            server.
                        </div>
                    </div>
                    <div className="flex flex-col items-center gap-4">
                        <div className="flex flex-col items-center gap-2 text-center">
                            <span className="text-xl font-semibold uppercase">
                                {isEnded && poll.winner
                                    ? `Match ${poll.winner} has been selected.`
                                    : 'Voting has Started!'}
                            </span>
                            <span className="text-xs text-[#fafafa]/80">
                                {isEnded && poll.winner ? (
                                    'Please wait while the match is loading.'
                                ) : (
                                    <>
                                        You can vote by writing the{' '}
                                        <span className="text-sm text-[#A560FB] font-bold">
                                            !vote[number]
                                        </span>{' '}
                                        of the match you would like to watch in
                                        the chat. <br /> Do not forget the
                                        exclamation mark before the number! :)
                                    </>
                                )}
                            </span>
                        </div>
                        <VoteCounts
                            maxVoteIndex={maxVoteItem?.index}
                            poll={poll}
                        />
                    </div>
                </div>

                {rightOptions.length > 0 && (
                    <div className="w-[690px] shrink-0 grid grid-cols-2 gap-2 p-3 pb-0 border-l border-l-[#212121]">
                        {rightOptions.map(match => (
                            <MatchCard
                                champions={champions}
                                game={games[match.index - 1]}
                                key={match.index}
                                match={match}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

function MatchCard({
    champions,
    game,
    match,
}: {
    champions: Champions
    game?: OverlayActiveGame | undefined
    match: OverlayPollOption
}) {
    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-col items-center justify-center gap-0.5 h-10 rounded-xl bg-[#8236E1] text-xs font-bold">
                <div className="flex gap-0.5 items-center">
                    Match {match.index}
                    <span>—</span>
                    <div className="flex max-h-4 px-1 py-0.5 items-center justify-center gap-0.5 rounded-md bg-[#282828] text-[11px] font-medium">
                        <svg
                            fill="none"
                            height="12"
                            viewBox="0 0 12 12"
                            width="12">
                            <path
                                clipRule="evenodd"
                                d="M10.5 6C10.5 8.48529 8.48529 10.5 6 10.5C3.51472 10.5 1.5 8.48529 1.5 6C1.5 3.51472 3.51472 1.5 6 1.5C8.48529 1.5 10.5 3.51472 10.5 6ZM9.21429 6C9.21429 7.77519 7.77519 9.21429 6 9.21429C4.2248 9.21429 2.78571 7.77519 2.78571 6C2.78571 4.2248 4.2248 2.78571 6 2.78571C7.77519 2.78571 9.21429 4.2248 9.21429 6ZM5.99984 3.42847H5.1427V5.14277V5.99989L5.71412 6.2856L5.99984 6.85702H8.57129V5.99991L6.51411 5.48563L5.99984 3.42847Z"
                                fill="#FAFAFA"
                                fillRule="evenodd"
                            />
                        </svg>
                        {game
                            ? `${Math.floor(game.gameLength / 60)} Mins`
                            : '? Mins'}
                    </div>
                </div>
                <span className="opacity-70 font-medium tracking-tight">
                    {game
                        ? `${game.proPlayers.length} Pro Players Found`
                        : `${match.players.length} Pro Players Found`}
                </span>
            </div>
            <AutoScrollList>
                {game
                    ? game.proPlayers.map((player, pi) => (
                          <PlayerRow
                              champions={champions}
                              key={pi}
                              player={player}
                          />
                      ))
                    : match.players.map((name, pi) => (
                          <div
                              className="w-full flex items-center gap-2 rounded-lg p-0.5 pr-2 bg-[#282828]"
                              key={pi}>
                              <div className="w-full flex items-center px-2 py-1.5">
                                  <span className="text-[#fafafa] text-xs font-bold">
                                      {name}
                                  </span>
                              </div>
                          </div>
                      ))}
            </AutoScrollList>
        </div>
    )
}

function VoteCounts({
    maxVoteIndex,
    poll,
}: {
    maxVoteIndex: number | undefined
    poll: OverlayPoll
}) {
    return (
        <div className="flex gap-3 flex-wrap justify-center">
            {poll.options.map(opt => (
                <div
                    className="flex flex-col items-center gap-2 text-[13px] font-semibold tracking-tight"
                    key={opt.index}>
                    Match {opt.index}
                    <div
                        className={`flex items-center justify-center px-[18px] h-8 rounded-lg text-sm font-medium ${maxVoteIndex === opt.index ? 'bg-[#8236E1]' : 'bg-[#282828]'}`}>
                        {opt.votes}
                    </div>
                </div>
            ))}
        </div>
    )
}
