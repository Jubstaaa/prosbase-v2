// Leaguepedia and manual entries mix full URLs, URLs without a scheme and bare handles
// (a Discord username). Anything that is a web address opens; a handle is copied.
export function toSocialUrl(link: string): string | null {
    const trimmed = link.trim()
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : /^[\w-]+(\.[\w-]+)+\//.test(trimmed) ? `https://${trimmed}` : null
    return candidate && URL.canParse(candidate) ? candidate : null
}
