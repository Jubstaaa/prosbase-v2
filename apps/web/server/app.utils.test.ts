import { describe, expect, test } from 'bun:test'

import { canonicalPath } from './app.utils.ts'

describe('canonicalPath', () => {
    test('never returns a protocol-relative path', () => {
        expect(canonicalPath('//evil.com/')).toBe('/evil.com')
        expect(canonicalPath('/lol//evil.com')).toBe('/evil.com')
        expect(canonicalPath('/\\evil.com/')).toBe('/evil.com')
        expect(canonicalPath('/lol/\\/evil.com')).toBe('/evil.com')
    })

    test('strips the retired /lol prefix and trailing slashes', () => {
        expect(canonicalPath('/lol/')).toBe('/')
        expect(canonicalPath('/lol')).toBe('/')
        expect(canonicalPath('/pros/')).toBe('/pros')
        expect(canonicalPath('/lol/pros/')).toBe('/pros')
    })

    test('leaves canonical paths alone', () => {
        expect(canonicalPath('/')).toBe('/')
        expect(canonicalPath('/player/faker')).toBe('/player/faker')
        expect(canonicalPath('/lolesports')).toBe('/lolesports')
    })
})
