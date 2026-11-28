import { Matrix, solve } from 'ml-matrix'

export interface WinModelMetrics {
    accuracy: number
    baselineLogLoss: number
    brier: number
    calibration: { n: number; observed: number; predicted: number }[]
    games: number
    logLoss: number
    samples: number
}

export interface WinSample {
    blue: WinSide
    blueWon: boolean
    gameId: string
    red: WinSide
}

export interface WinSide {
    barons: number
    dragons: string[]
    gold: number
    inhibitors: number
    kills: number
    towers: number
}

export type WinWeights = Record<string, number>

const souls = (side: WinSide) =>
    side.dragons.filter(dragon => dragon !== 'elder').length >= 4 ? 1 : 0
const elders = (side: WinSide) =>
    side.dragons.filter(dragon => dragon === 'elder').length

const FEATURES: [string, (blue: WinSide, red: WinSide) => number][] = [
    ['bias', () => 1],
    ['gold', (b, r) => (b.gold - r.gold) / 1000],
    [
        'goldLate',
        (b, r) => ((b.gold - r.gold) / 1000) * ((b.gold + r.gold) / 100_000),
    ],
    ['kills', (b, r) => (b.kills - r.kills) / 5],
    ['towers', (b, r) => b.towers - r.towers],
    ['inhibitors', (b, r) => b.inhibitors - r.inhibitors],
    ['dragons', (b, r) => b.dragons.length - r.dragons.length],
    ['barons', (b, r) => b.barons - r.barons],
    ['soul', (b, r) => souls(b) - souls(r)],
    ['elder', (b, r) => elders(b) - elders(r)],
]
const BASELINE = FEATURES.slice(0, 2)

function at(values: ArrayLike<number>, index: number): number {
    const value = values[index]
    if (value === undefined) throw new Error(`Index ${index} is out of range`)
    return value
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))

export function blueWinProbability(
    weights: WinWeights,
    blue: WinSide,
    red: WinSide
): number {
    return predict(FEATURES, weights, blue, red)
}

function predict(
    features: typeof FEATURES,
    weights: WinWeights,
    blue: WinSide,
    red: WinSide
): number {
    return sigmoid(
        features.reduce(
            (sum, [name, value]) =>
                sum + (weights[name] ?? 0) * value(blue, red),
            0
        )
    )
}

const MAX_ITERATIONS = 50
const TOLERANCE = 1e-8
const RIDGE = 1e-3

function fit(features: typeof FEATURES, samples: WinSample[]): WinWeights {
    const k = features.length
    const n = samples.length
    const X = new Float64Array(n * k)
    samples.forEach((sample, i) => {
        features.forEach(([, value], j) => {
            X[i * k + j] = value(sample.blue, sample.red)
        })
    })
    const y = samples.map(sample => (sample.blueWon ? 1 : 0))
    let weights = new Float64Array(k)

    for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
        const hessian = Matrix.zeros(k, k)
        const gradient = Matrix.zeros(k, 1)
        for (let i = 0; i < n; i++) {
            let z = 0
            for (let j = 0; j < k; j++) z += at(weights, j) * at(X, i * k + j)
            const p = sigmoid(z)
            const w = p * (1 - p)
            for (let a = 0; a < k; a++) {
                const xa = at(X, i * k + a)
                gradient.set(a, 0, gradient.get(a, 0) + (at(y, i) - p) * xa)
                for (let b = 0; b <= a; b++)
                    hessian.set(
                        a,
                        b,
                        hessian.get(a, b) + w * xa * at(X, i * k + b)
                    )
            }
        }
        for (let a = 0; a < k; a++)
            for (let b = 0; b < a; b++) hessian.set(b, a, hessian.get(a, b))
        for (let j = 1; j < k; j++) {
            hessian.set(j, j, hessian.get(j, j) + RIDGE * n)
            gradient.set(j, 0, gradient.get(j, 0) - RIDGE * n * at(weights, j))
        }
        const step = solve(hessian, gradient)
        weights = weights.map((weight, j) => weight + step.get(j, 0))
        if (step.norm() < TOLERANCE) break
    }
    return Object.fromEntries(
        features.map(([name], j) => [name, Number(at(weights, j).toFixed(5))])
    )
}

function logLoss(
    features: typeof FEATURES,
    weights: WinWeights,
    samples: WinSample[]
) {
    return (
        samples.reduce((sum, s) => {
            const p = Math.min(
                1 - 1e-9,
                Math.max(1e-9, predict(features, weights, s.blue, s.red))
            )
            return sum - (s.blueWon ? Math.log(p) : Math.log(1 - p))
        }, 0) / samples.length
    )
}

const hash = (value: string) =>
    Array.from(value).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

export function isTrustworthy(metrics: WinModelMetrics): boolean {
    if (metrics.games < 100 || metrics.logLoss >= metrics.baselineLogLoss)
        return false
    return metrics.calibration
        .filter(bin => bin.n >= 30)
        .every(bin => Math.abs(bin.predicted - bin.observed) <= 0.1)
}

export function trainWinModel(samples: WinSample[]): {
    metrics: WinModelMetrics
    weights: WinWeights
} {
    const test = samples.filter(s => hash(s.gameId) % 5 === 0)
    const train = samples.filter(s => hash(s.gameId) % 5 !== 0)
    const weights = fit(FEATURES, train)
    const baseline = fit(BASELINE, train)

    const bins = Array.from({ length: 10 }, () => ({
        n: 0,
        observed: 0,
        predicted: 0,
    }))
    let brier = 0
    let correct = 0
    for (const s of test) {
        const p = predict(FEATURES, weights, s.blue, s.red)
        const y = s.blueWon ? 1 : 0
        brier += (p - y) ** 2
        if ((p >= 0.5 ? 1 : 0) === y) correct++
        const bin = bins[Math.min(9, Math.floor(p * 10))]
        if (!bin) throw new Error('Calibration bin out of range')
        bin.predicted += p
        bin.observed += y
        bin.n++
    }

    return {
        metrics: {
            accuracy: Number((correct / test.length).toFixed(3)),
            baselineLogLoss: Number(
                logLoss(BASELINE, baseline, test).toFixed(4)
            ),
            brier: Number((brier / test.length).toFixed(4)),
            calibration: bins
                .filter(bin => bin.n > 0)
                .map(bin => ({
                    n: bin.n,
                    observed: Number((bin.observed / bin.n).toFixed(2)),
                    predicted: Number((bin.predicted / bin.n).toFixed(2)),
                })),
            games: new Set(samples.map(s => s.gameId)).size,
            logLoss: Number(logLoss(FEATURES, weights, test).toFixed(4)),
            samples: samples.length,
        },
        weights,
    }
}
