import { useState, useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, Input } from '@heroui/react'
import { adminApi } from '@/lib/api.ts'
import type { FormEvent } from 'react'
import { DashboardSection, dashboardLabelClass } from '@/components/dashboard-ui.tsx'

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
    const [error, setError] = useState('')
    const loginMutation = useMutation({
        mutationFn: (inputPassword: string) => adminApi.login(inputPassword),
    })

    const handleSubmit = useCallback(async (e: FormEvent) => {
        e.preventDefault()
        setError('')

        try {
            const result = await loginMutation.mutateAsync(password)

            if (result.error) {
                setError(result.error)
                return
            }

            queryClient.setQueryData(['admin-auth-me'], { authenticated: true })
            navigate('/dashboard')
        } catch {
            setError('Connection error')
        }
    }, [loginMutation, navigate, password, queryClient])

    return (
        <div className="min-h-screen flex items-center justify-center bg-pb-graydark">
            <DashboardSection className="w-full max-w-sm p-8" title="Admin Login" description="Restricted access panel">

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
                            classNames={{
                                inputWrapper: 'h-10 rounded-xl border border-white/5 bg-pb-graydark shadow-none data-[focus=true]:border-brand-500/50',
                                input: 'text-sm font-semibold text-white placeholder:text-white/30',
                            }}
                            placeholder="Enter admin password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                    </div>

                    {error && (
                        <p className="text-red-500 text-sm">{error}</p>
                    )}

                    <Button
                        type="submit"
                        isDisabled={loginMutation.isPending || !password}
                        className="h-10 w-full rounded-xl bg-brand-500 text-sm font-bold text-white"
                    >
                        {loginMutation.isPending ? 'Logging in...' : 'Login'}
                    </Button>
                </form>
            </DashboardSection>
        </div>
    )
}
