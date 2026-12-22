import { fileURLToPath } from 'node:url'
import tailwind from '@tailwindcss/vite'
import { defineConfig } from 'vite'
export default defineConfig({
	plugins: [tailwind()],
	server: {
		proxy: {
			'/coach-ws': {
				target: process.env.FLUX_COACH_TEST ? 'ws://127.0.0.1:4197' : 'ws://127.0.0.1:8097',
				ws: true,
			},
		},
	},
	resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
