import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'
import { profiles, tricks } from './src/tricks.ts'

const out = resolve('../../.temp/flux-motion/matrix')
await mkdir(out, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const browser = await chromium.launch({ channel: 'chrome' })
try {
	const page = await browser.newPage({ viewport: { width: 1080, height: 800 } })
	await page.goto(server.resolvedUrls.local[0])
	const canvas = page.locator('canvas')
	const button = (name) => page.getByRole('button', { name, exact: true })
	await expect(canvas).toHaveAttribute('data-phone', '117')
	const clip = await canvas.boundingBox()
	const chance = page.getByRole('slider', { name: /Success chance/ })
	const errors = []
	page.on('pageerror', (e) => errors.push(e.message))
	for (const [index, trick] of tricks.entries()) {
		await page.locator('#trick').click()
		await page.getByRole('option', { name: trick, exact: true }).click()
		let image = 0
		for (const stance of ['Regular', 'Goofy']) {
			await button(stance).click()
			for (const setup of ['Normal', 'Nollie', 'Switch', 'Fakie']) {
				await button(setup).click()
				for (const bail of [false, true]) {
					await chance.press(bail ? 'Home' : 'End')
					await button('New take').click()
					await expect(page.locator('.camera-label')).toContainText(
						`${trick} · ${stance} / ${setup}`,
					)
					for (const frame of bail ? [146, 174] : [86, 109, profiles[trick].catchFrame, 156]) {
						await page.getByLabel('Playhead').evaluate((input, n) => {
							Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
								input,
								String(n),
							)
							input.dispatchEvent(new Event('input', { bubbles: true }))
						}, frame)
						await expect(canvas).toHaveAttribute('data-phone', String(frame))
						await expect(canvas).toHaveAttribute('data-wide', String(frame))
						await page.screenshot({
							clip,
							path: resolve(out, `${index}-${String(image++).padStart(2, '0')}.jpg`),
							quality: 90,
						})
					}
				}
			}
		}
		execFileSync('ffmpeg', [
			'-v',
			'error',
			'-y',
			'-i',
			resolve(out, `${index}-%02d.jpg`),
			'-vf',
			'scale=400:224,tile=6x8:padding=2',
			'-frames:v',
			'1',
			resolve(out, `${index}.jpg`),
		])
		process.stdout.write(`${trick} reviewed\n`)
	}
	expect(errors).toEqual([])
} finally {
	await browser.close()
	await server.close()
}
