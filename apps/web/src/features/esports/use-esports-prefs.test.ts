import { describe, expect, test } from 'bun:test'

import { parseEsportsPrefs } from './use-esports-prefs.ts'

const DEFAULTS = { hideScores: false, sound: false, followedTeams: [], mediaLanguage: null }

describe('parseEsportsPrefs', () => {
    test('reads saved choices', () => {
        const saved = { hideScores: true, sound: true, followedTeams: ['lck:t1'], mediaLanguage: 'en' }
        expect(parseEsportsPrefs(JSON.stringify(saved))).toEqual(saved)
    })

    test('fills choices saved by an older version with the defaults', () => {
        expect(parseEsportsPrefs(JSON.stringify({ sound: true }))).toEqual({ ...DEFAULTS, sound: true })
    })

    test('replaces a wrongly typed choice with its default and keeps the others', () => {
        const raw = JSON.stringify({ hideScores: 'yes', sound: true, followedTeams: 'lck:t1', mediaLanguage: 7 })
        expect(parseEsportsPrefs(raw)).toEqual({ ...DEFAULTS, sound: true })
    })

    test('keeps the followed teams that are valid and drops the rest', () => {
        const raw = JSON.stringify({ followedTeams: ['lck:t1', 7, null, 'lec:g2'] })
        expect(parseEsportsPrefs(raw).followedTeams).toEqual(['lck:t1', 'lec:g2'])
    })

    test('falls back to the defaults for nothing saved, broken JSON or a value that is not an object', () => {
        expect(parseEsportsPrefs(null)).toEqual(DEFAULTS)
        expect(parseEsportsPrefs('{not json')).toEqual(DEFAULTS)
        expect(parseEsportsPrefs('[1,2]')).toEqual(DEFAULTS)
        expect(parseEsportsPrefs('null')).toEqual(DEFAULTS)
    })
})
