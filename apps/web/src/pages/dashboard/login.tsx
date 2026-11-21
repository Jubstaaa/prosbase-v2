import { useState, useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Input } from '@heroui/react'
import { adminApi, getErrorMessage } from '@/lib/api.ts'
import { ADMIN_SESSION_QUERY_KEY } from '@/lib/query-client.ts'
import { adminQueries } from './dashboard.queries.ts'
import type { FormEvent } from 'react'
import { DashboardSection, dashboardInputClass, dashboardLabelClass } from '@/components/dashboard-ui.tsx'

export function DashboardLoginPage() {
    useEffect(() => {
        const previousRobots = document.querySelector('meta[name="robots"]')
        const previousContent = previousRobots?.getAttribute('content')

        let robotsMeta = previousRobots
        if (!robotsMeta) {
            robotsMeta = document.createElement('meta')
            robotsMeta.setAttribute('name', 'robots')
            document.head.appendChild(robotsMeta)
        }

        robotsMeta.setAttribute('content', 'noindex, nofollow, noarchive')

        return () => {
            if (previousContent) {
                robotsMeta?.setAttribute('content', previousContent)
                return
            }

            if (!previousRobots && robotsMeta) {
                robotsMeta.remove()
            }
        }
    }, [])

    const navigate = useNavigate()
    const queryClient = useQueryClient()
    const [password, setPassword] = useState('')
    const [code, setCode] = useState('')
    const [error, setError] = useState('')
    const { data: session, isError: isSessionUnknown } = useQuery(adminQueries.session())
    const codeRequired = session?.codeRequired ?? false
    // Without the session check nobody knows whether a code is needed, so the field is offered
    // and sent only when filled in.
    const showCode = codeRequired || (isSessionUnknown && !session)
    const { mutateAsync, isPending } = useMutation({
        mutationFn: () => adminApi.login(password, showCode && code ? code : undefined),
    })

    const handleSubmit = useCallback(
        async (e: FormEvent) => {
            e.preventDefault()
            setError('')

            try {
                await mutateAsync()
                queryClient.setQueryData(ADMIN_SESSION_QUERY_KEY, { authenticated: true, codeRequired })
                await navigate('/dashboard')
            } catch (error) {
                setError(getErrorMessage(error, 'Connection error'))
            }
        },
        [codeRequired, mutateAsync, navigate, queryClient],
    )

    return (
        <main className="min-h-screen flex items-center justify-center bg-pb-graydark">
            {/* Outside the layout, so no route meta names the page. */}
            <title>Admin login · Prosbase</title>
            <DashboardSection className="w-full max-w-sm p-8" title="Admin Login" titleLevel="h1" description="Restricted access panel">
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="password" className={dashboardLabelClass}>
                            Password
                        </label>
                        <Input
                            id="password"
                            type="password"
                            autoFocus
                            autoComplete="current-password"
                            className={dashboardInputClass}
                            placeholder="Enter admin password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                    </div>

                    {showCode && (
                        <div>
                            <label htmlFor="code" className={dashboardLabelClass}>
                                Authenticator code
                            </label>
                            <Input
                                id="code"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                className={dashboardInputClass}
                                placeholder="6-digit code"
                                value={code}
                                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                            />
                        </div>
                    )}

                    {error && (
                        <p role="alert" className="text-red-500 text-sm">
                            {error}
                        </p>
                    )}

                    <Button
                        type="submit"
                        isDisabled={isPending || !password || (codeRequired && code.length !== 6)}
                        className="h-10 w-full rounded-xl bg-brand-700 text-sm font-bold text-white"
                    >
                        {isPending ? 'Logging in...' : 'Login'}
                    </Button>
                </form>
            </DashboardSection>
        </main>
    )
}
