import { describe, expect, test } from 'bun:test'

import { scrubReport, withoutUrlQueries } from './error-scrub.ts'

describe('scrubReport', () => {
    test('drops the query of every URL, the request details and the breadcrumbs', () => {
        const event = scrubReport({
            breadcrumbs: [
                { data: { url: 'https://prosbase.com/stream-overlay?key=s1' } },
            ],
            exception: {
                values: [
                    {
                        value: 'Failed https://prosbase.com/api/overlay/state?key=s2',
                    },
                ],
            },
            request: {
                query_string: 'key=s3',
                url: 'https://prosbase.com/stream-overlay?key=s3',
            },
        })

        expect(JSON.stringify(event)).not.toMatch(/key=s\d/)
        expect<object>(event).toEqual({
            exception: {
                values: [
                    { value: 'Failed https://prosbase.com/api/overlay/state' },
                ],
            },
            request: { url: 'https://prosbase.com/stream-overlay' },
        })
    })
})

describe('withoutUrlQueries', () => {
    test('cuts the query and fragment of absolute URLs and of paths', () => {
        expect(
            withoutUrlQueries(
                'GET /stream-overlay?key=1 from http://x.test/p#token=2 failed'
            )
        ).toBe('GET /stream-overlay from http://x.test/p failed')
    })

    test('keeps text without a URL as it is', () => {
        expect(withoutUrlQueries('Is it up? Yes #1 and/or no')).toBe(
            'Is it up? Yes #1 and/or no'
        )
    })
})
