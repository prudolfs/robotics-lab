import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

const out = resolve('../../docs/flux-motion/phase1')
const scratch = resolve('../../.temp/flux-motion')
await mkdir(out, { recursive: true })
await mkdir(scratch, { recursive: true })
const frames = await mkdtemp(resolve(scratch, 'review-'))
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const browser = await chromium.launch({ channel: 'chrome' })
try {
	const page = await browser.newPage({ viewport: { width: 1360, height: 860 } })
	await page.goto(server.resolvedUrls.local[0])
	const canvas = page.locator('canvas')
	await expect(canvas).toHaveAttribute('data-phone', '117')
	await page.evaluate(() => document.fonts.ready)
	await page.screenshot({ path: resolve(out, 'workbench.png') })
	let index = 0
	for (const [take, camera] of [
		[1, 'Inset'],
		[1, 'Phone'],
		[2, 'Inset'],
	]) {
		if (take === 2) await page.getByText('New take').click()
		await page.getByRole('button', { name: camera, exact: true }).click()
		await page.mouse.move(1, 1)
		await page.evaluate(() => document.activeElement.blur())
		for (let frame = 0; frame < 240; frame += 5) {
			await page.getByLabel('Playhead').evaluate((input, frame) => {
				Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
					input,
					String(frame),
				)
				input.dispatchEvent(new Event('input', { bubbles: true }))
			}, frame)
			await expect(canvas).toHaveAttribute('data-phone', String(frame))
			if (camera === 'Inset') await expect(canvas).toHaveAttribute('data-wide', String(frame))
			await page.screenshot({
				path: resolve(frames, `${String(index++).padStart(3, '0')}.jpg`),
				quality: 92,
				animations: 'disabled',
			})
		}
		await expect(page.locator('.status')).toHaveText(take === 1 ? 'Landed' : 'Bailed')
	}
	execFileSync('ffmpeg', [
		'-hide_banner',
		'-loglevel',
		'error',
		'-y',
		'-framerate',
		'24',
		'-i',
		resolve(frames, '%03d.jpg'),
		'-pix_fmt',
		'yuv420p',
		'-c:v',
		'libx264',
		'-crf',
		'17',
		'-movflags',
		'+faststart',
		resolve(out, 'replay.mp4'),
	])
} finally {
	await browser.close()
	await server.close()
}
