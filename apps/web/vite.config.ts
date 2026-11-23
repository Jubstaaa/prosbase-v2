import { defineConfig, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import { IMAGE_UPSTREAM_ORIGINS, imageUpstream } from './src/lib/image-proxy-paths.ts'

// Dev stand-in for server/image-proxy.ts: same paths, same allow-list, but the upstream bytes
// as they are (a splash arrives as Data Dragon's JPEG, not resized).
function devImageProxy(target: string): ProxyOptions {
    return {
        target,
        changeOrigin: true,
        headers: { Accept: 'image/webp' },
        bypass: (req) => (imageUpstream(req.url ?? '') ? undefined : false),
        rewrite: (requested) => {
            const upstream = imageUpstream(requested)
            if (!upstream) return requested
            const { pathname, search } = new URL(upstream.url)
            return `${pathname}${search}`
        },
    }
}

const devImageProxies = Object.fromEntries(
    Object.entries(IMAGE_UPSTREAM_ORIGINS).map(([source, origin]) => [`/img/${source}/`, devImageProxy(origin)]),
)

export default defineConfig({
    plugins: [react(), tailwindcss()],
    optimizeDeps: {
        include: ['@heroui/react', 'clsx', 'tailwind-merge'],
    },
    resolve: {
        alias: {
            '@': path.resolve(import.meta.dirname, './src'),
        },
    },
    // Vite's default host binds only ::1 on macOS, so a server holding 127.0.0.1:3000 does not stop
    // it and localhost reaches that server instead. An explicit IPv4 host with strictPort fails
    // instead; browsers fall back from ::1 to 127.0.0.1, so http://localhost:3000 still works.
    server: {
        host: '127.0.0.1',
        port: 3000,
        strictPort: true,
        proxy: devImageProxies,
    },
})
