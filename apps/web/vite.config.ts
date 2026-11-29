import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'
import svgr from 'vite-plugin-svgr'

export default defineConfig({
    optimizeDeps: {
        include: ['@heroui/react', 'clsx', 'tailwind-merge'],
    },
    plugins: [react(), svgr(), tailwindcss()],
    resolve: {
        alias: {
            '@': path.resolve(import.meta.dirname, './src'),
        },
    },

    server: {
        host: '127.0.0.1',
        port: 3000,
        strictPort: true,
    },
})
