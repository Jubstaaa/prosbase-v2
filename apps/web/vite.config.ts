import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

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
    // Vite's default host binds only ::1 on macOS, so a server already holding 127.0.0.1:3000 did
    // not stop it: localhost then reached that server. An explicit IPv4 host with strictPort fails
    // instead; browsers fall back from ::1 to 127.0.0.1, so http://localhost:3000 still works.
    server: {
        host: '127.0.0.1',
        port: 3000,
        strictPort: true,
    },
})
