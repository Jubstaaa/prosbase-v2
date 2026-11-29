export function toSocialUrl(link: string): null | string {
    const trimmed = link.trim()
    const candidate = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : /^[\w-]+(?:\.[\w-]+)+\//.test(trimmed)
          ? `https://${trimmed}`
          : null
    return candidate && URL.canParse(candidate) ? candidate : null
}
