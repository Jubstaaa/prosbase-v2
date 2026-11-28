import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
    build: {
        minify: !process.env.TAURI_ENV_DEBUG ? 'esbuild' : false,
        sourcemap: !!process.env.TAURI_ENV_DEBUG,
        target: 'esnext',
    },
    clearScreen: false,
    envPrefix: ['VITE_', 'TAURI_ENV_*'],
    plugins: [react(), tailwindcss()],

    server: {
        host: '127.0.0.1',
        port: 3003,
        strictPort: true,
    },
})
