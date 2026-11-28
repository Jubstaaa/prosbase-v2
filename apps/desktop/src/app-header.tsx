export type View = 'dashboard' | 'settings'

interface AppHeaderProps {
    connected: boolean
    onViewChange: (view: View) => void
    view: View
}

export function AppHeader({ connected, onViewChange, view }: AppHeaderProps) {
    return (
        <header className="flex items-center justify-between px-6 py-3.5 border-b border-white/[0.04] bg-pb-graydark">
            <div className="flex items-center gap-4">
                <span className="text-lg font-black text-white tracking-wider">
                    PROS<span className="text-brand-500">BASE</span>
                </span>
                <div className="h-4 w-px bg-white/10" />
                <span className="text-[10px] font-black text-white/20 uppercase tracking-[0.2em]">
                    Stream Manager
                </span>
            </div>
            <div className="flex items-center gap-2.5">
                {connected && (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 bg-pb-green/10 border border-pb-green/20 rounded-lg">
                        <div className="w-1.5 h-1.5 rounded-full bg-pb-green animate-pulse" />
                        <span className="text-[9px] font-black text-pb-green uppercase tracking-wider">
                            Connected
                        </span>
                    </div>
                )}
                <button
                    className="px-3.5 py-1.5 text-[10px] font-black text-white/40 hover:text-white uppercase tracking-wider bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.04] rounded-lg transition-all"
                    onClick={() => {
                        onViewChange(
                            view === 'settings' ? 'dashboard' : 'settings'
                        )
                    }}>
                    {view === 'settings' ? 'Dashboard' : 'Settings'}
                </button>
            </div>
        </header>
    )
}
