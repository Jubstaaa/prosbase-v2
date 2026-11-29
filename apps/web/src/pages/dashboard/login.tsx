import type { SyntheticEvent } from 'react'

import { Button, Input } from '@heroui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import {
    dashboardInputClass,
    dashboardLabelClass,
    DashboardSection,
} from '@/features/dashboard/dashboard-ui.tsx'
import { adminApi } from '@/lib/admin-api.ts'
import { getErrorMessage } from '@/lib/api-core.ts'
import { ADMIN_SESSION_QUERY_KEY } from '@/lib/query-client.ts'

import { adminQueries } from './dashboard.queries.ts'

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
                robotsMeta.setAttribute('content', previousContent)
                return
            }

            if (!previousRobots) {
                robotsMeta.remove()
            }
        }
    }, [])

    const navigate = useNavigate()
    const queryClient = useQueryClient()
    const [password, setPassword] = useState('')
    const [code, setCode] = useState('')
    const [error, setError] = useState('')
    const { data: session, isError: isSessionUnknown } = useQuery(
        adminQueries.session()
    )
    const codeRequired = session?.codeRequired ?? false

    const showCode = codeRequired || (isSessionUnknown && !session)
    const { isPending, mutateAsync } = useMutation({
        mutationFn: () =>
            adminApi.login(password, showCode && code ? code : undefined),
    })

    const handleSubmit = useCallback(
        async (e: SyntheticEvent) => {
            e.preventDefault()
            setError('')

            try {
                await mutateAsync()
                queryClient.setQueryData(ADMIN_SESSION_QUERY_KEY, {
                    authenticated: true,
                    codeRequired,
                })
                await navigate('/dashboard')
            } catch (error) {
                setError(getErrorMessage(error, 'Connection error'))
            }
        },
        [codeRequired, mutateAsync, navigate, queryClient]
    )

    return (
        <main className="min-h-screen flex items-center justify-center bg-pb-graydark">
            <title>Admin login · Prosbase</title>
            <DashboardSection
                className="w-full max-w-sm p-8"
                description="Restricted access panel"
                title="Admin Login"
                titleLevel="h1">
                <form
                    className="space-y-4"
                    onSubmit={event => void handleSubmit(event)}>
                    <div>
                        <label
                            className={dashboardLabelClass}
                            htmlFor="password">
                            Password
                        </label>
                        <Input
                            autoComplete="current-password"
                            // eslint-disable-next-line jsx-a11y/no-autofocus -- the login page has a single field the user needs to type in
                            autoFocus
                            className={dashboardInputClass}
                            id="password"
                            onChange={e => {
                                setPassword(e.target.value)
                            }}
                            placeholder="Enter admin password"
                            type="password"
                            value={password}
                        />
                    </div>

                    {showCode && (
                        <div>
                            <label
                                className={dashboardLabelClass}
                                htmlFor="code">
                                Authenticator code
                            </label>
                            <Input
                                autoComplete="one-time-code"
                                className={dashboardInputClass}
                                id="code"
                                inputMode="numeric"
                                maxLength={6}
                                onChange={e => {
                                    setCode(
                                        e.target.value.replaceAll(/\D/g, '')
                                    )
                                }}
                                placeholder="6-digit code"
                                value={code}
                            />
                        </div>
                    )}

                    {error && (
                        <p className="text-red-500 text-sm" role="alert">
                            {error}
                        </p>
                    )}

                    <Button
                        className="h-10 w-full rounded-xl bg-brand-700 text-sm font-bold text-white"
                        isDisabled={
                            isPending ||
                            !password ||
                            (codeRequired && code.length !== 6)
                        }
                        type="submit">
                        {isPending ? 'Logging in...' : 'Login'}
                    </Button>
                </form>
            </DashboardSection>
        </main>
    )
}
