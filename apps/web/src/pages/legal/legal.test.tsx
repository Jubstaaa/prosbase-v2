import type { ComponentType } from 'react'

import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { renderRoute } from '@/test/render.tsx'

import { CookiesPage } from './cookies.tsx'
import { LEGAL_LAST_UPDATED } from './legal.constants.ts'
import { PrivacyPolicyPage } from './privacy-policy.tsx'
import { TermsOfServicePage } from './terms-of-service.tsx'

afterEach(cleanup)

const LEGAL_PAGES: [
    title: string,
    Page: ComponentType,
    updated: string,
    contact: string,
][] = [
    [
        'Privacy Policy',
        PrivacyPolicyPage,
        LEGAL_LAST_UPDATED.privacyPolicy,
        'mailto:privacy@prosbase.com',
    ],
    [
        'Terms of Service',
        TermsOfServicePage,
        LEGAL_LAST_UPDATED.termsOfService,
        'mailto:contact@prosbase.com',
    ],
    [
        'Cookie Policy',
        CookiesPage,
        LEGAL_LAST_UPDATED.cookies,
        'mailto:privacy@prosbase.com',
    ],
]

describe('legal pages', () => {
    test.each(LEGAL_PAGES)(
        '%s states when it last changed and who to contact',
        (title, Page, updated, contact) => {
            renderRoute(<Page />)

            expect(
                screen.getByRole('heading', { level: 1, name: title })
            ).toBeTruthy()
            expect(screen.getByText(updated).tagName).toBe('TIME')
            expect(
                screen
                    .getAllByRole('link')
                    .some(link => link.getAttribute('href') === contact)
            ).toBe(true)
        }
    )

    test('the privacy policy points to the cookie policy', () => {
        renderRoute(<PrivacyPolicyPage />)

        expect(
            screen
                .getAllByRole('link')
                .some(link => link.getAttribute('href') === '/cookies')
        ).toBe(true)
    })
})
