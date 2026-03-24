import { useState, useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Button, Input } from '@heroui/react'
import { adminApi } from '@/lib/api.ts'
import type { FormEvent } from 'react'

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

            navigate('/dashboard')
        } catch {
            setError('Connection error')
        }
    }, [loginMutation, navigate, password])

    return (
        <div className="min-h-screen flex items-center justify-center bg-pb-graydark">
            <div className="w-full max-w-sm p-8 bg-pb-graymid rounded-2xl border border-white/5">
                <h1 className="text-2xl font-bold text-center mb-8">Admin Login</h1>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="password" className="block text-sm font-medium text-white/60 mb-2">
                            Password
                        </label>
                        <Input
                            id="password"
                            type="password"
                            autoFocus
                            autoComplete="current-password"
                            className="bg-pb-graydark border border-white/10 rounded-lg"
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
                        className="w-full bg-brand-500 text-white"
                    >
                        {loginMutation.isPending ? 'Logging in...' : 'Login'}
                    </Button>
                </form>
            </div>
        </div>
    )
}
