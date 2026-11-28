import { afterEach, describe, expect, spyOn, test } from 'bun:test'

import { playSound, unlockAudio } from './esports.ts'

const realAudio = globalThis.Audio

afterEach(() => {
    globalThis.Audio = realAudio
})

describe('playSound', () => {
    test('reports a sound that fails to play instead of dropping it silently', async () => {
        const failure = new Error('The element has no supported sources.')
        let plays = 0
        globalThis.Audio = class {
            src = ''
            play() {
                plays++
                return plays === 1 ? Promise.resolve() : Promise.reject(failure)
            }
        } as unknown as typeof Audio
        const warn = spyOn(console, 'warn').mockImplementation(() => {})

        unlockAudio()
        playSound('https://cdn.example/kill.mp3')
        await Promise.resolve()
        await Promise.resolve()

        expect(warn).toHaveBeenCalledWith(
            '[Esports] Could not play sound https://cdn.example/kill.mp3:',
            failure
        )
        warn.mockRestore()
    })
})
