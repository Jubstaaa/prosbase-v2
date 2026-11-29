import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { ICON_TYPES } from './icon-map.ts'
import { Icon } from './icon.tsx'
import { ROLE_ICON_KEYS } from './role-icon-map.ts'
import { RoleIcon } from './role-icon.tsx'

afterEach(cleanup)

describe('Icon', () => {
    test.each(ICON_TYPES)(
        '%s renders an svg that passes props through',
        type => {
            const { container } = render(<Icon className="probe" type={type} />)

            const svg = container.querySelector('svg')
            expect(svg).not.toBeNull()
            expect(svg?.getAttribute('class')).toContain('probe')
            expect(
                container.querySelectorAll('path, circle, rect').length
            ).toBeGreaterThan(0)
        }
    )
})

describe('RoleIcon', () => {
    test.each(ROLE_ICON_KEYS)(
        '%s renders sized, tinted and case-insensitive',
        role => {
            const { container } = render(
                <RoleIcon
                    className="probe"
                    height={20}
                    role={role.toUpperCase()}
                    width={24}
                />
            )

            const svg = container.querySelector('svg')
            expect(svg?.getAttribute('height')).toBe('20')
            expect(svg?.getAttribute('width')).toBe('24')
            expect(svg?.getAttribute('class')).toContain('fill-[#FAFAFA]')
            expect(svg?.getAttribute('class')).toContain('probe')
        }
    )

    test('renders nothing for a missing or unknown role', () => {
        const prototypeKey = 'constructor'
        const unknownRole = 'barista'

        expect(render(<RoleIcon />).container.innerHTML).toBe('')
        expect(
            render(<RoleIcon role={prototypeKey} />).container.innerHTML
        ).toBe('')
        expect(
            render(<RoleIcon role={unknownRole} />).container.innerHTML
        ).toBe('')
    })
})
