import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
    plugins: [react(), tailwindcss()],
    clearScreen: false,
    // Same as apps/web: without an explicit IPv4 host, strictPort only checks ::1 on macOS.
    server: {
        host: '127.0.0.1',
        port: 3003,
        strictPort: true,
    },
    envPrefix: ['VITE_', 'TAURI_ENV_*'],
    build: {
        target: 'esnext',
        minify: !process.env.TAURI_ENV_DEBUG ? 'esbuild' : false,
        sourcemap: !!process.env.TAURI_ENV_DEBUG,
    },
})
