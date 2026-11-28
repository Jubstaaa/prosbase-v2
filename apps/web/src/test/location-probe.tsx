import { useLocation } from 'react-router'

export function LocationProbe() {
    const location = useLocation()
    return (
        <output aria-label="Current address">
            {location.pathname + location.search}
        </output>
    )
}
