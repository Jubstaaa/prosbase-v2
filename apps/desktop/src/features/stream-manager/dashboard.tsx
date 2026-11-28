import type { PollState } from './twitch-bot.ts'

interface DashboardProps {
    currentGame: null | string
    logs: string[]
    onStart: () => void
    onStop: () => void
    poll: null | PollState
    running: boolean
    status: string
}

export function Dashboard({
    currentGame,
    logs,
    onStart,
    onStop,
    poll,
    running,
    status,
}: DashboardProps) {
    return (
        <div className="p-6 space-y-5">
            <div className="bg-pb-graymid rounded-2xl border border-white/[0.04] p-5 shadow-xl">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <button
                            className={`relative px-8 py-3 rounded-xl text-sm font-black uppercase tracking-wider transition-all duration-200 ${
                                running
                                    ? 'bg-pb-red/90 hover:bg-pb-red text-white shadow-lg shadow-pb-red/20'
                                    : 'bg-brand-500 hover:bg-brand-600 text-white shadow-lg shadow-brand-500/20'
                            }`}
                            onClick={running ? onStop : onStart}>
                            {running ? 'Stop' : 'Start Streaming'}
                        </button>
                        <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-2">
                                <div
                                    className={`w-2 h-2 rounded-full transition-colors ${
                                        running
                                            ? 'bg-pb-green animate-pulse'
                                            : 'bg-white/10'
                                    }`}
                                />
                                <span className="text-xs font-bold text-white/50 uppercase tracking-widest">
                                    {running ? 'Running' : 'Idle'}
                                </span>
                            </div>
                            <span className="text-[11px] text-white/30 font-medium">
                                {status}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {currentGame && (
                <div className="bg-pb-graymid rounded-2xl border border-brand-500/15 p-5 shadow-xl relative overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-r from-brand-500/5 to-transparent" />
                    <div className="relative flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-brand-500/15 flex items-center justify-center shrink-0">
                            <div className="w-3 h-3 rounded-full bg-brand-500 animate-pulse" />
                        </div>
                        <div>
                            <div className="text-[10px] font-black text-brand-500 uppercase tracking-[0.2em] mb-1">
                                Now Spectating
                            </div>
                            <div className="text-sm font-bold text-white">
                                {currentGame}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {poll && poll.status !== 'idle' && (
                <div className="bg-pb-graymid rounded-2xl border border-white/[0.04] overflow-hidden shadow-xl">
                    <div className="px-5 py-3.5 border-b border-white/[0.04] flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div
                                className={`w-1.5 h-1.5 rounded-full ${poll.status === 'active' ? 'bg-brand-500 animate-pulse' : 'bg-white/20'}`}
                            />
                            <span className="text-xs font-black text-white/50 uppercase tracking-[0.15em]">
                                {poll.status === 'active'
                                    ? 'Poll Active'
                                    : 'Poll Ended'}
                            </span>
                        </div>
                        <div className="flex items-center gap-3">
                            {poll.status === 'active' &&
                                poll.timeLeft != null && (
                                    <span className="text-xs font-black text-brand-500 tabular-nums">
                                        {poll.timeLeft}s
                                    </span>
                                )}
                            <span className="text-[10px] text-white/30 font-bold">
                                {poll.totalVotes} votes
                            </span>
                        </div>
                    </div>
                    <div className="p-4 space-y-2">
                        {poll.options.map(opt => {
                            const pct =
                                poll.totalVotes > 0
                                    ? Math.round(
                                          (opt.votes / poll.totalVotes) * 100
                                      )
                                    : 0
                            const isWinner =
                                poll.status === 'ended' &&
                                poll.winner === opt.index

                            return (
                                <div
                                    className={`relative rounded-xl overflow-hidden transition-all duration-300 ${
                                        isWinner
                                            ? 'border border-brand-500/30 bg-brand-500/[0.06] shadow-md shadow-brand-500/5'
                                            : 'border border-white/[0.04] bg-pb-graylight/30'
                                    }`}
                                    key={opt.index}>
                                    <div
                                        className={`absolute inset-y-0 left-0 transition-all duration-700 ease-out ${
                                            isWinner
                                                ? 'bg-brand-500/10'
                                                : 'bg-white/[0.02]'
                                        }`}
                                        style={{ width: `${pct}%` }}
                                    />
                                    <div className="relative flex items-center justify-between px-4 py-3">
                                        <div className="flex items-center gap-3">
                                            <span
                                                className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black ${
                                                    isWinner
                                                        ? 'bg-brand-500/20 text-brand-500'
                                                        : 'bg-white/5 text-white/20'
                                                }`}>
                                                {opt.index}
                                            </span>
                                            <span className="text-xs font-bold text-white">
                                                {opt.label}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-bold text-white/50 tabular-nums">
                                                {opt.votes}
                                            </span>
                                            <span
                                                className={`text-[10px] font-black tabular-nums ${
                                                    isWinner
                                                        ? 'text-brand-500'
                                                        : 'text-white/20'
                                                }`}>
                                                {pct}%
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>
            )}

            <div className="bg-pb-graymid rounded-2xl border border-white/[0.04] overflow-hidden shadow-xl">
                <div className="px-5 py-3 border-b border-white/[0.04]">
                    <span className="text-[10px] font-black text-white/30 uppercase tracking-[0.2em]">
                        Activity Log
                    </span>
                </div>
                <div className="h-56 overflow-y-auto p-4">
                    {logs.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full gap-2 text-white/15">
                            <div className="text-2xl">&#9654;</div>
                            <span className="text-[10px] font-bold uppercase tracking-widest">
                                Press Start to begin
                            </span>
                        </div>
                    ) : (
                        <div className="font-mono text-[11px] space-y-1">
                            {logs.map((log, i) => (
                                <div
                                    className={`leading-relaxed ${
                                        log.includes('ERROR') ||
                                        log.includes('failed')
                                            ? 'text-pb-red/70'
                                            : log.includes('Found') ||
                                                log.includes('Launched') ||
                                                log.includes('connected')
                                              ? 'text-pb-green/70'
                                              : log.includes('voted')
                                                ? 'text-brand-500/60'
                                                : 'text-white/30'
                                    }`}
                                    key={i}>
                                    {log}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
