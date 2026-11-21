import { afterAll, afterEach, describe, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'

// Testing Library reads the DOM globals when it loads, so they must exist before it is imported.
GlobalRegistrator.register()
afterAll(() => GlobalRegistrator.unregister())

const { act, cleanup, fireEvent, render, within } = await import('@testing-library/react')
const { Login } = await import('./login.tsx')

afterEach(cleanup)

// Testing Library's screen is bound to the document of whichever test file loaded it first, and
// each file registers its own, so queries go through the current body instead.
function page() {
    return within(document.body)
}

function deferred() {
    let resolve!: () => void
    const promise = new Promise<void>((res) => {
        resolve = res
    })
    return { promise, resolve }
}

function passwordInput() {
    return page().getByLabelText<HTMLInputElement>('Admin Password')
}

function codeInput() {
    return page().getByLabelText<HTMLInputElement>(/Authenticator Code/)
}

function loginButton() {
    return page().getByRole<HTMLButtonElement>('button', { name: /Login|Connecting/ })
}

function submit() {
    return act(() => {
        fireEvent.submit(loginButton())
        return Promise.resolve()
    })
}

describe('Login', () => {
    test('cannot be submitted without a password', async () => {
        const onLogin = mock((_password: string, _code: string) => Promise.resolve())
        render(<Login onLogin={onLogin} />)

        expect(loginButton().disabled).toBe(true)
        fireEvent.change(passwordInput(), { target: { value: '   ' } })
        await submit()

        expect(onLogin).not.toHaveBeenCalled()
    })

    test('sends the password and the code, keeping only the digits of the code', async () => {
        const onLogin = mock((_password: string, _code: string) => Promise.resolve())
        render(<Login onLogin={onLogin} />)

        fireEvent.change(passwordInput(), { target: { value: 'secret' } })
        fireEvent.change(codeInput(), { target: { value: '12 34-56' } })
        await submit()

        expect(codeInput().value).toBe('123456')
        expect(onLogin.mock.calls).toEqual([['secret', '123456']])
    })

    test('shows that it is connecting until the login settles', async () => {
        const pending = deferred()
        render(<Login onLogin={() => pending.promise} />)

        fireEvent.change(passwordInput(), { target: { value: 'secret' } })
        await submit()

        expect(loginButton().textContent).toBe('Connecting...')
        expect(loginButton().disabled).toBe(true)

        await act(() => {
            pending.resolve()
            return pending.promise
        })
        expect(loginButton().textContent).toBe('Login')
    })

    test('shows why a login failed and lets the user try again', async () => {
        const onLogin = mock(() => Promise.reject(new Error('Invalid password or code')))
        render(<Login onLogin={onLogin} />)

        fireEvent.change(passwordInput(), { target: { value: 'wrong' } })
        await submit()

        expect(page().getByRole('alert').textContent).toBe('Invalid password or code')
        expect(loginButton().disabled).toBe(false)
    })

    test('a new attempt clears the previous error', async () => {
        let attempt = 0
        render(<Login onLogin={() => (++attempt === 1 ? Promise.reject(new Error('Invalid password or code')) : Promise.resolve())} />)

        fireEvent.change(passwordInput(), { target: { value: 'secret' } })
        await submit()
        expect(page().getByText('Invalid password or code')).toBeTruthy()
        await submit()

        expect(page().queryByText('Invalid password or code')).toBeNull()
    })

    test('shows the notices the app could not log anywhere else', () => {
        render(<Login onLogin={() => Promise.resolve()} notices={['Logout failed: config.json: disk full']} />)

        expect(page().getByRole('alert').textContent).toContain('Logout failed: config.json: disk full')
    })

    test('falls back to a generic message when the failure has none', async () => {
        render(<Login onLogin={() => Promise.reject(new Error(''))} />)

        fireEvent.change(passwordInput(), { target: { value: 'secret' } })
        await submit()

        expect(page().getByRole('alert').textContent).toBe('Login failed')
    })
})
