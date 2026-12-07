export function canonicalPath(pathname: string): string {
    return (
        pathname
            .replaceAll(/[\\/]+/g, '/')
            .replace(/^\/lol(?=\/|$)/, '')
            .replace(/\/$/, '') || '/'
    )
}
