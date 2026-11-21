import { useLocation } from 'react-router'

// Shows the current address, for tests that check what a screen writes into it.
export function LocationProbe() {
    const location = useLocation()
    return <output aria-label="Current address">{location.pathname + location.search}</output>
}
