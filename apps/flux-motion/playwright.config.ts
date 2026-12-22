import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4196'
export default defineConfig({
	testDir: 'e2e',
	workers: 1,
	outputDir: '../../.temp/flux-motion/results',
	use: { channel: 'chrome', baseURL, viewport: { width: 1360, height: 900 } },
	webServer: [
		{ command: 'bun ../flux-motion-server/test-service.ts', port: 4197 },
		{
			command:
				'pnpm build && FLUX_COACH_TEST=1 pnpm exec vite preview --host 127.0.0.1 --port 4196 --strictPort',
			url: baseURL,
		},
	],
})
