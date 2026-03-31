interface PollOption {
    index: number
    label: string
    players: string[]
    votes: number
}

interface PollState {
    status: 'idle' | 'active' | 'ended'
    options: PollOption[]
    winner?: number
    timeLeft?: number
    totalVotes: number
}

interface PollOverlayProps {
    poll: PollState | null
}

export function PollOverlay({ poll }: PollOverlayProps) {
    if (!poll || poll.status === 'idle') return null

    const maxVotes = Math.max(...poll.options.map((o) => o.votes), 1)
    const isEnded = poll.status === 'ended'

    return (
        <div className="w-full min-h-screen flex flex-col justify-end p-4">
            <div className="bg-[#121212]/90 backdrop-blur-sm rounded-2xl border border-[#212121] overflow-hidden max-w-md">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#212121]">
                    <div className="flex items-center gap-3">
                        <span className="text-xs font-black text-white tracking-wider">
                            PROS<span className="text-[#8236E1]">BASE</span>
                        </span>
                        <span className="text-[10px] font-bold text-[#8236E1] uppercase tracking-wider">
                            {isEnded ? 'Poll Results' : 'Vote Now!'}
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        {!isEnded && poll.timeLeft != null && (
                            <span className="text-xs font-bold text-white/60 tabular-nums">{poll.timeLeft}s</span>
                        )}
                        <span className="text-[10px] text-white/30 font-medium">{poll.totalVotes} votes</span>
                    </div>
                </div>
                <div className="p-3 space-y-2">
                    <p className="text-[10px] text-white/40 font-medium px-1 mb-1">
                        Type <span className="text-[#8236E1] font-bold">!vote [number]</span> in chat
                    </p>
                    {poll.options.map((option) => {
                        const pct = poll.totalVotes > 0 ? Math.round((option.votes / poll.totalVotes) * 100) : 0
                        const isWinner = isEnded && poll.winner === option.index

                        return (
                            <div
                                key={option.index}
                                className={`relative rounded-xl overflow-hidden border ${
                                    isWinner ? 'border-[#8236E1]/60 bg-[#8236E1]/10' : 'border-[#212121] bg-[#282828]/50'
                                }`}
                            >
                                <div
                                    className={`absolute inset-y-0 left-0 transition-all duration-500 ${isWinner ? 'bg-[#8236E1]/20' : 'bg-white/[0.03]'}`}
                                    style={{ width: `${(option.votes / maxVotes) * 100}%` }}
                                />
                                <div className="relative flex items-center justify-between px-3 py-2.5">
                                    <div className="flex items-center gap-2.5">
                                        <span className={`text-sm font-black ${isWinner ? 'text-[#8236E1]' : 'text-white/30'}`}>{option.index}</span>
                                        <div className="flex flex-col">
                                            <span className="text-xs font-bold text-white">{option.label}</span>
                                            {option.players.length > 0 && (
                                                <span className="text-[10px] text-white/40 font-medium">{option.players.join(', ')}</span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-white/60 tabular-nums">{option.votes}</span>
                                        <span className={`text-[10px] font-bold tabular-nums ${isWinner ? 'text-[#8236E1]' : 'text-white/30'}`}>{pct}%</span>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            </div>
        </div>
    )
}
