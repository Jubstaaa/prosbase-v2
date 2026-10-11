export interface WinSide {
    gold: number
    kills: number
    towers: number
    inhibitors: number
    barons: number
    dragons: string[]
}

export interface WinSample {
    gameId: string
    blueWon: boolean
    blue: WinSide
    red: WinSide
}

export type WinWeights = Record<string, number>

export interface WinModelMetrics {
    games: number
    samples: number
    logLoss: number
    baselineLogLoss: number
    brier: number
    accuracy: number
    calibration: { predicted: number, observed: number, n: number }[]
}

const souls = (side: WinSide) => (side.dragons.filter((dragon) => dragon !== 'elder').length >= 4 ? 1 : 0)
const elders = (side: WinSide) => side.dragons.filter((dragon) => dragon === 'elder').length

// Blue-minus-red stats scaled to about unit size. Total gold stands in for game time, which
// frames do not carry: the same gold lead decides more late than early.
const FEATURES: [string, (blue: WinSide, red: WinSide) => number][] = [
    ['bias', () => 1],
    ['gold', (b, r) => (b.gold - r.gold) / 1000],
    ['goldLate', (b, r) => ((b.gold - r.gold) / 1000) * ((b.gold + r.gold) / 100_000)],
    ['kills', (b, r) => (b.kills - r.kills) / 5],
    ['towers', (b, r) => b.towers - r.towers],
    ['inhibitors', (b, r) => b.inhibitors - r.inhibitors],
    ['dragons', (b, r) => b.dragons.length - r.dragons.length],
    ['barons', (b, r) => b.barons - r.barons],
    ['soul', (b, r) => souls(b) - souls(r)],
    ['elder', (b, r) => elders(b) - elders(r)],
]
const BASELINE = FEATURES.slice(0, 2)

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))

function predict(features: typeof FEATURES, weights: WinWeights, blue: WinSide, red: WinSide) {
    return sigmoid(features.reduce((sum, [name, value]) => sum + (weights[name] ?? 0) * value(blue, red), 0))
}

export function blueWinProbability(weights: WinWeights, blue: WinSide, red: WinSide) {
    return predict(FEATURES, weights, blue, red)
}

function fit(features: typeof FEATURES, samples: WinSample[], epochs: number) {
    const rows = samples.map((sample) => features.map(([, value]) => value(sample.blue, sample.red)))
    const weights = new Array(features.length).fill(0)
    const learningRate = 0.05
    const l2 = 1e-4
    for (let epoch = 0; epoch < epochs; epoch++) {
        const gradient = new Array(weights.length).fill(0)
        rows.forEach((row, i) => {
            const error = sigmoid(row.reduce((sum, v, j) => sum + v * weights[j]!, 0)) - (samples[i]!.blueWon ? 1 : 0)
            row.forEach((v, j) => { gradient[j] += error * v })
        })
        weights.forEach((w, j) => { weights[j] = w - learningRate * (gradient[j] / rows.length + (j > 0 ? l2 * w : 0)) })
    }
    return Object.fromEntries(features.map(([name], j) => [name, Number(weights[j]!.toFixed(5))]))
}

function logLoss(features: typeof FEATURES, weights: WinWeights, samples: WinSample[]) {
    return samples.reduce((sum, s) => {
        const p = Math.min(1 - 1e-9, Math.max(1e-9, predict(features, weights, s.blue, s.red)))
        return sum - (s.blueWon ? Math.log(p) : Math.log(1 - p))
    }, 0) / samples.length
}

const hash = (value: string) => [...value].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

// Games, not frames, are split into train and test, so minutes of one game never sit on
// both sides and inflate the score.
export function trainWinModel(samples: WinSample[], epochs = 3000): { weights: WinWeights, metrics: WinModelMetrics } {
    const test = samples.filter((s) => hash(s.gameId) % 5 === 0)
    const train = samples.filter((s) => hash(s.gameId) % 5 !== 0)
    const weights = fit(FEATURES, train, epochs)
    const baseline = fit(BASELINE, train, epochs)

    const bins = Array.from({ length: 10 }, () => ({ predicted: 0, observed: 0, n: 0 }))
    let brier = 0
    let correct = 0
    for (const s of test) {
        const p = predict(FEATURES, weights, s.blue, s.red)
        const y = s.blueWon ? 1 : 0
        brier += (p - y) ** 2
        if ((p >= 0.5 ? 1 : 0) === y) correct++
        const bin = bins[Math.min(9, Math.floor(p * 10))]!
        bin.predicted += p
        bin.observed += y
        bin.n++
    }

    return {
        weights,
        metrics: {
            games: new Set(samples.map((s) => s.gameId)).size,
            samples: samples.length,
            logLoss: Number(logLoss(FEATURES, weights, test).toFixed(4)),
            baselineLogLoss: Number(logLoss(BASELINE, baseline, test).toFixed(4)),
            brier: Number((brier / test.length).toFixed(4)),
            accuracy: Number((correct / test.length).toFixed(3)),
            calibration: bins
                .filter((bin) => bin.n > 0)
                .map((bin) => ({ predicted: Number((bin.predicted / bin.n).toFixed(2)), observed: Number((bin.observed / bin.n).toFixed(2)), n: bin.n })),
        },
    }
}

// A model is published only if it beats the gold-only baseline and its well-populated
// calibration buckets stay within 10 points of what actually happened.
export function isTrustworthy(metrics: WinModelMetrics) {
    if (metrics.games < 100 || metrics.logLoss >= metrics.baselineLogLoss) return false
    return metrics.calibration.filter((bin) => bin.n >= 30).every((bin) => Math.abs(bin.predicted - bin.observed) <= 0.1)
}
