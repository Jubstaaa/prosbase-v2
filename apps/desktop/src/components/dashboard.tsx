import type { PollState } from '../lib/twitch-bot.ts'

interface DashboardProps {
    running: boolean
    status: string
    poll: PollState | null
    currentGame: string | null
    logs: string[]
    onStart: () => void
    onStop: () => void
}

export function Dashboard({ running, status, poll, currentGame, logs, onStart, onStop }: DashboardProps) {
    return (
        <div className="p-6 space-y-6">
            <div className="flex items-center gap-4">
                <button
                    onClick={running ? onStop : onStart}
                    className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                        running
                            ? 'bg-red-600 hover:bg-red-700 text-white'
                            : 'bg-purple-600 hover:bg-purple-700 text-white'
                    }`}
                >
                    {running ? 'Stop' : 'Start'}
                </button>
                <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${running ? 'bg-green-500 animate-pulse' : 'bg-white/20'}`} />
                    <span className="text-sm font-medium text-white/60">{status}</span>
                </div>
            </div>

            {currentGame && (
                <div className="bg-purple-600/10 border border-purple-500/20 rounded-xl p-4">
                    <div className="text-[10px] font-bold text-purple-400 uppercase tracking-widest mb-1">Now Spectating</div>
                    <div className="text-sm font-bold text-white">{currentGame}</div>
                </div>
            )}

            {poll && poll.status !== 'idle' && (
                <div className="bg-white/[0.02] border border-white/5 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white/40 uppercase tracking-widest">
                            Poll — {poll.status === 'active' ? 'Active' : 'Ended'}
                        </span>
                        <span className="text-xs text-white/30">
                            {poll.totalVotes} votes
                            {poll.status === 'active' && poll.timeLeft != null && ` • ${poll.timeLeft}s`}
                        </span>
                    </div>
                    <div className="space-y-2">
                        {poll.options.map((opt) => {
                            const pct = poll.totalVotes > 0
                                ? Math.round((opt.votes / poll.totalVotes) * 100)
                                : 0
                            const isWinner = poll.status === 'ended' && poll.winner === opt.index

                            return (
                                <div
                                    key={opt.index}
                                    className={`relative rounded-lg overflow-hidden border ${
                                        isWinner
                                            ? 'border-purple-500/40 bg-purple-500/10'
                                            : 'border-white/5 bg-white/[0.02]'
                                    }`}
                                >
                                    <div
                                        className={`absolute inset-y-0 left-0 ${isWinner ? 'bg-purple-500/15' : 'bg-white/[0.02]'}`}
                                        style={{ width: `${pct}%` }}
                                    />
                                    <div className="relative flex items-center justify-between px-3 py-2">
                                        <div className="flex items-center gap-2">
                                            <span className={`text-xs font-black ${isWinner ? 'text-purple-400' : 'text-white/20'}`}>
                                                {opt.index}
                                            </span>
                                            <span className="text-xs font-bold text-white">{opt.label}</span>
                                        </div>
                                        <span className="text-[10px] font-bold text-white/30 tabular-nums">
                                            {opt.votes} ({pct}%)
                                        </span>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>
            )}

            <div className="bg-white/[0.02] border border-white/5 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-white/5">
                    <span className="text-xs font-bold text-white/40 uppercase tracking-widest">Logs</span>
                </div>
                <div className="p-3 h-64 overflow-y-auto font-mono text-[11px] text-white/40 space-y-0.5">
                    {logs.length === 0 ? (
                        <div className="text-white/20 text-center py-8">No logs yet. Press Start to begin.</div>
                    ) : (
                        logs.map((log, i) => (
                            <div key={i} className="leading-relaxed">{log}</div>
                        ))
                    )}
                </div>
            </div>
        </div>
    )
}
