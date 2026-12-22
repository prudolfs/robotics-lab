import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const browser = await chromium.launch({ channel: 'chrome' })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const command = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim()
const memory = () => {
	const pid = command('lsof', '-tiTCP:8098', '-sTCP:LISTEN')
	return {
		swap: command('sysctl', '-n', 'vm.swapusage'),
		footprint: command('vmmap', '-summary', pid)
			.split('\n')
			.filter((line) => line.startsWith('Physical footprint')),
	}
}
try {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
	await page.goto(new URL('?probe', server.resolvedUrls.local[0]).href)
	await page.waitForFunction(() => window.probe?.ready)
	const results = {}
	for (const mode of ['baseline', 'active']) {
		const before = memory()
		await page.evaluate(() => {
			window.probe.frames = []
		})
		if (mode === 'active') {
			const proc = spawn('bun', ['scripts/flux-motion/mlx/eval.ts', mode], {
				cwd: '../..',
				stdio: 'inherit',
			})
			if ((await once(proc, 'exit'))[0] !== 0) throw Error('Inference failed')
		} else await page.waitForTimeout(6000)
		const frames = await page.evaluate(() => window.probe.frames.slice(20).sort((a, b) => a - b))
		results[mode] = {
			count: frames.length,
			median: frames[Math.floor(frames.length / 2)],
			p95: frames[Math.floor(frames.length * 0.95)],
			before,
			after: memory(),
		}
	}
	await writeFile('../../docs/flux-motion/phase3/timing.json', JSON.stringify(results, null, 2))
} finally {
	await browser.close()
	await server.close()
}
