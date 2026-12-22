import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

const fixture = JSON.parse(await readFile('src/fixtures/land.json', 'utf8'))
const out = resolve('../../docs/flux-motion/phase2.7')
const scratch = resolve('../../.temp/flux-motion')
await mkdir(out, { recursive: true })
await mkdir(scratch, { recursive: true })
const frames = await mkdtemp(resolve(scratch, 'promo-'))
const viewport = { width: 1600, height: 900 }
const review = process.argv.includes('--motion')
const runs = [
	{ attempt: 2, setup: 'Normal', result: 'Under-rotation' },
	{ attempt: 3, setup: 'Normal', result: 'Kick-away' },
	{ attempt: 4, setup: 'Normal', result: 'Shoulder flip' },
	{ attempt: 7, setup: 'Normal', result: 'Crash' },
	...['Normal', 'Nollie', 'Fakie', 'Switch'].map((setup, i) => ({
		attempt: 8 + i,
		setup,
		result: 'Landed',
	})),
]
const segments = review
	? runs.map((run) => ({
			...run,
			view: 'Phone',
			from: 60,
			to: run.result === 'Shoulder flip' ? 336 : 240,
			step: 2,
		}))
	: [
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
	await button('180°').click()
	await expect(canvas).toHaveAttribute('data-tripod', '180')
	await page.mouse.move(0, 0)
	await page.screenshot({ path: resolve(out, 'workbench.png'), animations: 'disabled' })
	await button('0°').click()
	await button('Wide').click()
	await page.mouse.move(0, 0)
	await page.evaluate(() => document.activeElement.blur())
	await expect(canvas).toHaveAttribute('data-phone', '')

	async function clean() {
		await page.getByRole('button', { name: /Clean view/ }).click()
		await expect(page.locator('aside')).toBeHidden()
		await expect.poll(() => canvas.boundingBox()).toEqual({ x: 0, y: 0, ...viewport })
	}
	if (!review) await clean()
	let index = 0
	let attempt = 1
	for (const { view, from, to, step, setup, attempt: target, result } of segments) {
		if (review) {
			await button(setup).click()
			await page
				.getByRole('slider', { name: /Success chance/ })
				.press(result === 'Landed' ? 'End' : 'Home')
			while (attempt < target) {
				await button('New take').click()
				await expect(page.locator('.toolbar')).toContainText(
					`Take ${String(++attempt).padStart(2, '0')}`,
				)
			}
			await seek(240, 'Wide')
			await expect(page.locator('.camera-label')).toContainText(setup)
			if (result !== 'Landed') await expect(page.locator('.camera-label')).toContainText(result)
			await clean()
		}
		await page.keyboard.press(view === 'Phone' ? 'p' : 'w')
		for (let frame = from; frame < to; frame += step) {
			await seek(frame, view)
			if (review && result === 'Landed' && frame === 86)
				await page.screenshot({ path: resolve(out, `${setup.toLowerCase()}-pop.png`) })
			if (frame === 117 && view === 'Phone')
				await page.screenshot({ path: resolve(out, 'phone.png') })
			await page.screenshot({
				path: resolve(frames, `${String(index++).padStart(3, '0')}.jpg`),
				quality: 95,
			})
		}
		if (review) {
			await page.keyboard.press('Escape')
			await button('Wide').click()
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
		resolve(out, review ? 'motion.mp4' : 'kickflip.mp4'),
	])
	if (review) {
		// Use the same source frames for a full-speed pass and a half-speed replay.
		for (const [result, file] of [
			['Shoulder flip', 'shoulder-flip.mp4'],
			['Crash', 'back-crash.mp4'],
		]) {
			const clip = segments.find((s) => s.result === result)
			const first = segments
				.slice(0, segments.indexOf(clip))
				.reduce((count, s) => count + (s.to - s.from) / s.step, 0)
			const length = (clip.to - clip.from) / clip.step
			execFileSync('ffmpeg', [
				'-hide_banner',
				'-loglevel',
				'error',
				'-y',
				'-framerate',
				'60',
				'-start_number',
				String(first),
				'-i',
				resolve(frames, '%03d.jpg'),
				'-filter_complex',
				`trim=end_frame=${length},split[normal][slow];[normal]fps=30[a];[slow]setpts=2*PTS,fps=30[b];[a][b]concat=n=2:v=1:a=0,format=yuv420p`,
				'-c:v',
				'libx264',
				'-crf',
				'16',
				'-movflags',
				'+faststart',
				resolve(out, file),
			])
		}
	}
	await writeFile(
		resolve(out, review ? 'motion.json' : 'capture.json'),
		JSON.stringify(
			{
				fixture,
				viewport,
				sourceHz: 120,
				fps: 30,
				frames: index,
				segments,
				phoneFrame: review ? undefined : 117,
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
