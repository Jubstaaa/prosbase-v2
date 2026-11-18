import { describe, expect, test } from 'bun:test'
import { blueWinProbability, isTrustworthy, trainWinModel } from './win-model.ts'
import type { WinSample, WinSide } from './win-model.ts'

const side = (gold: number, towers = 0, barons = 0, dragons: string[] = []): WinSide => ({
    gold,
    kills: 0,
    towers,
    inhibitors: 0,
    barons,
    dragons,
})

// Synthetic games where the side with the gold lead usually wins, so the fitted weights
// have a known direction.
function syntheticGames(count: number): WinSample[] {
    let seed = 1
    const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
    return Array.from({ length: count }, (_, g) => {
        const lead = (random() - 0.5) * 8000
        const blueWon = random() < 1 / (1 + Math.exp(-lead / 2000))
        return [10, 20, 30].map((minute) => ({
            gameId: `g${g}`,
            blueWon,
            blue: side(20_000 + minute * 1500 + lead * (minute / 30), Math.max(0, Math.round(lead / 2500))),
            red: side(20_000 + minute * 1500, Math.max(0, Math.round(-lead / 2500))),
        }))
    }).flat()
}

describe('trainWinModel', () => {
    const { weights, metrics } = trainWinModel(syntheticGames(400))

    test("a gold lead raises the leading side's chances", () => {
        expect(blueWinProbability(weights, side(60_000), side(55_000))).toBeGreaterThan(0.6)
        expect(blueWinProbability(weights, side(55_000), side(60_000))).toBeLessThan(0.4)
    })

    test('an even game is close to a coin flip', () => {
        expect(Math.abs(blueWinProbability(weights, side(40_000), side(40_000)) - 0.5)).toBeLessThan(0.1)
    })

    test('reports held-out metrics against the gold-only baseline', () => {
        expect(metrics.games).toBe(400)
        expect(metrics.logLoss).toBeLessThan(0.69)
        expect(metrics.accuracy).toBeGreaterThan(0.6)
    })
})

describe('isTrustworthy', () => {
    const base = {
        games: 500,
        samples: 5000,
        logLoss: 0.5,
        baselineLogLoss: 0.55,
        brier: 0.17,
        accuracy: 0.72,
        calibration: [{ predicted: 0.7, observed: 0.68, n: 200 }],
    }

    test('accepts a calibrated model that beats the baseline', () => {
        expect(isTrustworthy(base)).toBe(true)
    })

    test('rejects too little data, no gain over gold alone, or poor calibration', () => {
        expect(isTrustworthy({ ...base, games: 50 })).toBe(false)
        expect(isTrustworthy({ ...base, logLoss: 0.56 })).toBe(false)
        expect(isTrustworthy({ ...base, calibration: [{ predicted: 0.8, observed: 0.6, n: 200 }] })).toBe(false)
    })
})
