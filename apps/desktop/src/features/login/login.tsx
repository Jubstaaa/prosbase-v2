import { useCallback, useState } from 'react'

interface LoginProps {
    notices?: string[]
    onLogin: (password: string, code: string) => Promise<void>
}

export function Login({ notices = [], onLogin }: LoginProps) {
    const [password, setPassword] = useState('')
    const [code, setCode] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    const handleSubmit = useCallback(
        async (e: React.SyntheticEvent<HTMLFormElement>) => {
            e.preventDefault()
            if (!password.trim()) return

            setLoading(true)
            setError('')

            try {
                await onLogin(password, code)
            } catch (err) {
                setError(
                    (err instanceof Error && err.message) || 'Login failed'
                )
            } finally {
                setLoading(false)
            }
        },
        [password, code, onLogin]
    )

    return (
        <div className="min-h-screen flex items-center justify-center bg-main p-6">
            <div className="w-full max-w-sm">
                <LoginHeader />
                <LoginNotices notices={notices} />

                <form
                    className="bg-pb-graymid rounded-2xl border border-white/[0.04] p-6 shadow-xl space-y-4"
                    onSubmit={e => {
                        void handleSubmit(e)
                    }}>
                    <div>
                        <label
                            className="text-[10px] font-bold text-white/40 uppercase tracking-wider"
                            htmlFor="admin-password">
                            Admin Password
                        </label>
                        <input
                            // eslint-disable-next-line jsx-a11y/no-autofocus -- the login screen has a single field the user needs to type in
                            autoFocus
                            className="mt-1.5 w-full bg-pb-graylight/50 border border-white/[0.06] rounded-xl px-3.5 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-brand-500/50 transition-colors"
                            id="admin-password"
                            onChange={e => {
                                setPassword(e.target.value)
                            }}
                            placeholder="Enter admin password"
                            type="password"
                            value={password}
                        />
                    </div>

                    <div>
                        <label
                            className="text-[10px] font-bold text-white/40 uppercase tracking-wider"
                            htmlFor="admin-code">
                            Authenticator Code{' '}
                            <span className="normal-case text-white/25">
                                (if enabled)
                            </span>
                        </label>
                        <input
                            autoComplete="one-time-code"
                            className="mt-1.5 w-full bg-pb-graylight/50 border border-white/[0.06] rounded-xl px-3.5 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-brand-500/50 transition-colors"
                            id="admin-code"
                            inputMode="numeric"
                            maxLength={6}
                            onChange={e => {
                                setCode(e.target.value.replaceAll(/\D/g, ''))
                            }}
                            placeholder="6-digit code"
                            value={code}
                        />
                    </div>

                    <div className="text-[9px] text-white/20 font-medium">
                        Connecting to prosbase.com
                    </div>

                    {error && (
                        <div
                            className="text-xs font-bold text-pb-red/80 bg-pb-red/10 border border-pb-red/20 rounded-lg px-3 py-2"
                            role="alert">
                            {error}
                        </div>
                    )}

                    <button
                        className="w-full py-3 bg-brand-500 hover:bg-brand-600 disabled:bg-brand-500/30 disabled:cursor-not-allowed rounded-xl text-sm font-black uppercase tracking-wider transition-all shadow-lg shadow-brand-500/20"
                        disabled={loading || !password.trim()}
                        type="submit">
                        {loading ? 'Connecting...' : 'Login'}
                    </button>
                </form>
            </div>
        </div>
    )
}

function LoginHeader() {
    return (
        <div className="text-center mb-8">
            <span className="text-2xl font-black text-white tracking-wider">
                PROS<span className="text-brand-500">BASE</span>
            </span>
            <p className="text-[10px] font-black text-white/20 uppercase tracking-[0.3em] mt-2">
                Stream Manager
            </p>
        </div>
    )
}

function LoginNotices({ notices }: { notices: string[] }) {
    if (notices.length === 0) return null
    return (
        <ul
            className="mb-4 space-y-1 text-xs font-bold text-white/70 bg-white/5 border border-white/10 rounded-lg px-3 py-2"
            role="alert">
            {notices.map((notice, i) => (
                <li key={i}>{notice}</li>
            ))}
        </ul>
    )
}
