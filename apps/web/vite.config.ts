import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import { defineConfig } from 'vite'
import svgr from 'vite-plugin-svgr'

export default defineConfig(({ command }) => ({
    environments: {
        ssr: {
            build: {
                rolldownOptions: {
                    input: './server/index.ts',
                },
            },
        },
    },
    optimizeDeps: {
        include: ['@heroui/react', 'clsx', 'tailwind-merge'],
    },
    plugins: [reactRouter(), svgr(), tailwindcss()],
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
    ssr: {
        noExternal: command === 'build' ? true : [],
    },
}))
