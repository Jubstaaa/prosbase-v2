import { useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { formatRank, winRate, cn } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'

export function GhostsPage() {
    const [page, setPage] = useState(1)
    const [claimId, setClaimId] = useState<number | null>(null)

    const { data, isLoading, isError } = useQuery({
        queryKey: ['ghosts', page],
        queryFn: () => fetch(`/api/ghosts?page=${page}&limit=50`).then((r) => r.json()),
    })

    if (isLoading) return <Loading />
    if (isError) return <ErrorMessage />

    return (
        <div>
            <div className="mb-6">
                <h1 className="text-2xl font-bold">Ghost Players</h1>
                <p className="text-sm text-gray-400 mt-1">
                    Master+ accounts not linked to any known pro player. Know who they are? Submit a claim!
                </p>
            </div>

            {data && data.length > 0 && (
                <>
                    <div className="bg-dark-800 rounded-xl border border-dark-600 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-dark-600 text-left text-xs text-gray-500 uppercase">
                                        <th className="px-4 py-3">#</th>
                                        <th className="px-4 py-3">Summoner</th>
                                        <th className="px-4 py-3 hidden sm:table-cell">Region</th>
                                        <th className="px-4 py-3">Rank</th>
                                        <th className="px-4 py-3 hidden sm:table-cell">Win Rate</th>
                                        <th className="px-4 py-3 w-24"></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.map((ghost: any, i: number) => (
                                        <tr key={ghost.id} className="border-b border-dark-700 hover:bg-dark-700/50 transition-colors">
                                            <td className="px-4 py-3 text-sm text-gray-500">
                                                {(page - 1) * 50 + i + 1}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className="text-sm font-medium">
                                                    {ghost.gameName}
                                                    <span className="text-gray-500">#{ghost.tagLine}</span>
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-400 hidden sm:table-cell">
                                                {ghost.regionCode}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="text-sm font-medium">{formatRank(ghost.rank)}</div>
                                                <div className="text-xs text-gray-500">{ghost.leaguePoints} LP</div>
                                            </td>
                                            <td className="px-4 py-3 text-sm hidden sm:table-cell">
                                                <span className={cn(
                                                    'font-medium',
                                                    parseInt(winRate(ghost.wins, ghost.losses)) >= 50 ? 'text-win' : 'text-loss',
                                                )}>
                                                    {winRate(ghost.wins, ghost.losses)}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <button
                                                    type="button"
                                                    onClick={() => setClaimId(claimId === ghost.id ? null : ghost.id)}
                                                    className="text-xs text-brand-500 hover:text-brand-400 font-medium"
                                                >
                                                    {claimId === ghost.id ? 'Cancel' : 'Claim'}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {claimId && <ClaimForm summonerId={claimId} onClose={() => setClaimId(null)} />}

                    <div className="flex justify-center gap-2 mt-6">
                        <button
                            type="button"
                            disabled={page === 1}
                            onClick={() => setPage((p) => p - 1)}
                            className="px-4 py-2 bg-dark-700 border border-dark-600 rounded-lg text-sm text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-dark-600 transition-colors"
                        >
                            Previous
                        </button>
                        <span className="px-4 py-2 text-sm text-gray-400">Page {page}</span>
                        <button
                            type="button"
                            disabled={!data || data.length < 50}
                            onClick={() => setPage((p) => p + 1)}
                            className="px-4 py-2 bg-dark-700 border border-dark-600 rounded-lg text-sm text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-dark-600 transition-colors"
                        >
                            Next
                        </button>
                    </div>
                </>
            )}

            {data && data.length === 0 && (
                <div className="text-center py-12 text-gray-500 text-sm">
                    No ghost players found. Workers are still scanning...
                </div>
            )}
        </div>
    )
}

function ClaimForm({ summonerId, onClose }: { summonerId: number; onClose: () => void }) {
    const queryClient = useQueryClient()
    const [form, setForm] = useState({
        name: '',
        surname: '',
        role: '',
        proof: '',
        socialMediaAccounts: '',
    })
    const [submitted, setSubmitted] = useState(false)

    const mutation = useMutation({
        mutationFn: () =>
            fetch(`/api/ghosts/${summonerId}/claim`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(form),
            }).then((r) => {
                if (!r.ok) throw new Error('Failed')
                return r.json()
            }),
        onSuccess: () => {
            setSubmitted(true)
            queryClient.invalidateQueries({ queryKey: ['ghosts'] })
        },
    })

    const handleSubmit = useCallback((e: React.FormEvent) => {
        e.preventDefault()
        if (!form.name || !form.proof) return
        mutation.mutate()
    }, [form, mutation])

    if (submitted) {
        return (
            <div className="mt-4 bg-dark-800 rounded-xl border border-win/20 p-6 text-center">
                <p className="text-win font-medium">Claim submitted! We'll review it shortly.</p>
                <button
                    type="button"
                    onClick={onClose}
                    className="mt-3 text-sm text-gray-400 hover:text-white"
                >
                    Close
                </button>
            </div>
        )
    }

    return (
        <div className="mt-4 bg-dark-800 rounded-xl border border-brand-500/20 p-6">
            <h3 className="text-sm font-semibold text-gray-400 uppercase mb-4">Submit Claim</h3>
            <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                        type="text"
                        placeholder="Player name *"
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        className="bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
                        required
                    />
                    <input
                        type="text"
                        placeholder="Surname"
                        value={form.surname}
                        onChange={(e) => setForm((f) => ({ ...f, surname: e.target.value }))}
                        className="bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
                    />
                </div>
                <select
                    value={form.role}
                    onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                    className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"
                >
                    <option value="">Select role</option>
                    <option value="TOP">Top</option>
                    <option value="JUNGLE">Jungle</option>
                    <option value="MIDDLE">Mid</option>
                    <option value="BOTTOM">ADC</option>
                    <option value="UTILITY">Support</option>
                </select>
                <textarea
                    placeholder="Proof (links, screenshots, how you know) *"
                    value={form.proof}
                    onChange={(e) => setForm((f) => ({ ...f, proof: e.target.value }))}
                    rows={3}
                    className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 resize-none"
                    required
                />
                <input
                    type="text"
                    placeholder="Social media links (Twitter, Discord, etc.)"
                    value={form.socialMediaAccounts}
                    onChange={(e) => setForm((f) => ({ ...f, socialMediaAccounts: e.target.value }))}
                    className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
                />
                <div className="flex gap-3">
                    <button
                        type="submit"
                        disabled={mutation.isPending}
                        className="px-4 py-2 bg-brand-500 hover:bg-brand-600 rounded-lg text-sm font-medium text-white disabled:opacity-50 transition-colors"
                    >
                        {mutation.isPending ? 'Submitting...' : 'Submit Claim'}
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 bg-dark-700 border border-dark-600 rounded-lg text-sm text-gray-400 hover:text-white transition-colors"
                    >
                        Cancel
                    </button>
                </div>
            </form>
        </div>
    )
}
