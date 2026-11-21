import { useCallback, useState } from 'react'

interface LoginProps {
    onLogin: (password: string, code: string) => Promise<void>
    // What the activity log would show, which is not on screen while logged out.
    notices?: string[]
}

export function Login({ onLogin, notices = [] }: LoginProps) {
    const [password, setPassword] = useState('')
    const [code, setCode] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    const handleSubmit = useCallback(
        async (e: React.FormEvent) => {
            e.preventDefault()
            if (!password.trim()) return

            setLoading(true)
            setError('')

            try {
                await onLogin(password, code)
            } catch (err) {
                setError((err instanceof Error && err.message) || 'Login failed')
            } finally {
                setLoading(false)
            }
        },
        [password, code, onLogin],
    )

    return (
        <div className="min-h-screen flex items-center justify-center bg-main p-6">
            <div className="w-full max-w-sm">
                <div className="text-center mb-8">
                    <span className="text-2xl font-black text-white tracking-wider">
                        PROS<span className="text-brand-500">BASE</span>
                    </span>
                    <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.3em] mt-2">Stream Manager</p>
                </div>

                {notices.length > 0 && (
                    <ul
                        role="alert"
                        className="mb-4 space-y-1 text-xs font-bold text-white/70 bg-white/5 border border-white/10 rounded-lg px-3 py-2"
                    >
                        {notices.map((notice, i) => (
                            <li key={i}>{notice}</li>
                        ))}
                    </ul>
                )}

                <form onSubmit={handleSubmit} className="bg-pb-graymid rounded-2xl border border-white/[0.04] p-6 shadow-xl space-y-4">
                    <div>
                        <label htmlFor="admin-password" className="text-[10px] font-bold text-white/40 uppercase tracking-wider">
                            Admin Password
                        </label>
                        <input
                            id="admin-password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            // The app opens on this screen and the password is the only thing to do here.
                            // eslint-disable-next-line jsx-a11y/no-autofocus
                            autoFocus
                            className="mt-1.5 w-full bg-pb-graylight/50 border border-white/[0.06] rounded-xl px-3.5 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-brand-500/50 transition-colors"
                            placeholder="Enter admin password"
                        />
                    </div>

                    <div>
                        <label htmlFor="admin-code" className="text-[10px] font-bold text-white/40 uppercase tracking-wider">
                            Authenticator Code <span className="normal-case text-white/25">(if enabled)</span>
                        </label>
                        <input
                            id="admin-code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={code}
                            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                            className="mt-1.5 w-full bg-pb-graylight/50 border border-white/[0.06] rounded-xl px-3.5 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-brand-500/50 transition-colors"
                            placeholder="6-digit code"
                        />
                    </div>

                    <div className="text-[9px] text-white/20 font-medium">Connecting to prosbase.com</div>

                    {error && (
                        <div
                            role="alert"
                            className="text-xs font-bold text-pb-red/80 bg-pb-red/10 border border-pb-red/20 rounded-lg px-3 py-2"
                        >
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading || !password.trim()}
                        className="w-full py-3 bg-brand-500 hover:bg-brand-600 disabled:bg-brand-500/30 disabled:cursor-not-allowed rounded-xl text-sm font-black uppercase tracking-wider transition-all shadow-lg shadow-brand-500/20"
                    >
                        {loading ? 'Connecting...' : 'Login'}
                    </button>
                </form>
            </div>
        </div>
    )
}
