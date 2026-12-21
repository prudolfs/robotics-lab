import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

const fixture = JSON.parse(await readFile('src/fixtures/land.json', 'utf8'))
const out = resolve('../../docs/flux-motion/phase2.5')
const scratch = resolve('../../.temp/flux-motion')
await mkdir(out, { recursive: true })
await mkdir(scratch, { recursive: true })
const frames = await mkdtemp(resolve(scratch, 'promo-'))
const viewport = { width: 1600, height: 900 }
const segments = [
	{ view: 'Wide', from: 0, to: 240, step: 4 },
	{ view: 'Phone', from: 0, to: 84, step: 4 },
	{ view: 'Phone', from: 84, to: 168, step: 1 },
	{ view: 'Phone', from: 168, to: 240, step: 4 },
]
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const browser = await chromium.launch({ channel: 'chrome' })
try {
	const page = await browser.newPage({ viewport })
	const errors = []
	page.on('pageerror', (e) => errors.push(e.message))
	await page.goto(server.resolvedUrls.local[0])
	const canvas = page.locator('canvas')
	const button = (name) => page.getByRole('button', { name, exact: true })
	const playhead = page.getByLabel('Playhead')
	async function seek(frame, view) {
		await playhead.evaluate((input, n) => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
				input,
				String(n),
			)
			input.dispatchEvent(new Event('input', { bubbles: true }))
		}, frame)
		await expect(canvas).toHaveAttribute(`data-${view.toLowerCase()}`, String(frame))
	}
	await expect(canvas).toHaveAttribute('data-wide', '117')
	await page.evaluate(() => document.fonts.ready)
	await expect(page.locator('.camera-label')).toContainText(fixture.settings.trick)
	await button('Wide').click()
	await page.mouse.move(0, 0)
	await page.evaluate(() => document.activeElement.blur())
	await expect(canvas).toHaveAttribute('data-phone', '')
	await page.screenshot({ path: resolve(out, 'workbench.png'), animations: 'disabled' })
	await page.getByRole('button', { name: /Clean view/ }).click()
	await expect(page.locator('aside')).toBeHidden()
	await expect.poll(() => canvas.boundingBox()).toEqual({ x: 0, y: 0, ...viewport })
	let index = 0
	for (const { view, from, to, step } of segments) {
		await page.keyboard.press(view === 'Phone' ? 'p' : 'w')
		for (let frame = from; frame < to; frame += step) {
			await seek(frame, view)
			if (frame === 117 && view === 'Phone')
				await page.screenshot({ path: resolve(out, 'phone.png') })
			await page.screenshot({
				path: resolve(frames, `${String(index++).padStart(3, '0')}.jpg`),
				quality: 95,
			})
		}
	}
	await expect(page.locator('.status')).toHaveText(fixture.result)
	expect(errors).toEqual([])
	execFileSync('ffmpeg', [
		'-hide_banner',
		'-loglevel',
		'error',
		'-y',
		'-framerate',
		'30',
		'-i',
		resolve(frames, '%03d.jpg'),
		'-vf',
		'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
		'-colorspace',
		'bt709',
		'-color_primaries',
		'bt709',
		'-color_trc',
		'bt709',
		'-c:v',
		'libx264',
		'-crf',
		'16',
		'-movflags',
		'+faststart',
		resolve(out, 'kickflip.mp4'),
	])
	await writeFile(
		resolve(out, 'capture.json'),
		JSON.stringify(
			{
				fixture,
				viewport,
				sourceHz: 120,
				fps: 30,
				frames: index,
				segments,
				phoneFrame: 117,
				chrome: browser.version(),
			},
			null,
			2,
		).concat('\n'),
	)
} finally {
	await browser.close()
	await server.close()
}
