import { execFileSync } from 'node:child_process'
import { link, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

const fixture = JSON.parse(await readFile('src/fixtures/land.json', 'utf8'))
const coach = JSON.parse(await readFile('media/coach.json', 'utf8'))
const scratch = '../../.temp/flux-motion'
for (const dir of ['media', 'screenshots', scratch]) await mkdir(dir, { recursive: true })
const frames = await mkdtemp(join(scratch, 'readme-'))
const viewport = { width: 1600, height: 900 }
const segments = [
	{ view: 'Inset', from: 0, to: 240, step: 4 },
	{ view: 'Coach', action: 'question', frames: 30 },
	{ view: 'Coach', action: 'answer', frames: 180 },
	{ view: 'Inset', action: 'timestamp', frames: 30 },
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
	// Replay one recorded MLX exchange without connecting to a personal chat database.
	await page.routeWebSocket('**/coach-ws', (socket) => {
		const chats = []
		socket.onMessage((raw) => {
			const message = JSON.parse(raw)
			if (message.type === 'send') {
				const { id, chat, attachment, question } = message
				expect(attachment).toEqual([fixture])
				expect(question).toBe(coach.question)
				const { title, notes, answer, model } = coach
				chats.push({
					id: chat,
					title,
					notes,
					attachment,
					turns: [{ id, chat, question, answer, model, state: 'complete' }],
				})
			}
			socket.send(JSON.stringify({ type: 'history', chats }))
		})
	})
	await page.goto(server.resolvedUrls.local[0])
	const canvas = page.locator('canvas')
	const button = (name) => page.getByRole('button', { name, exact: true })
	await expect(canvas).toHaveAttribute('data-phone', '117')
	await page.evaluate(() => document.fonts.ready)
	async function seek(frame) {
		await page.getByLabel('Playhead').evaluate((input, n) => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
				input,
				String(n),
			)
			input.dispatchEvent(new Event('input', { bubbles: true }))
		}, frame)
		await expect(canvas).toHaveAttribute('data-phone', String(frame))
	}
	async function phone() {
		await button('Phone').click()
		await page.getByRole('button', { name: /Clean view/ }).click()
		await page.mouse.move(0, 0)
		await expect.poll(() => canvas.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() })
	}
	async function still(name, frame, clip) {
		await seek(frame)
		await page.mouse.move(0, 0)
		await page.screenshot({ path: `screenshots/${name}.png`, animations: 'disabled', clip })
	}
	await page.setViewportSize({ width: 1080, height: 1080 })
	await still('overview', 117)
	await page.setViewportSize(viewport)
	let count = 0
	const framePath = () => join(frames, `${String(count++).padStart(3, '0')}.jpg`)
	for (const { view, from, to, step, action, frames: hold } of segments) {
		if (action) {
			if (action === 'question') {
				await page.getByText('Ask coach').click()
				await page.getByLabel('Ask Coach', { exact: true }).fill(coach.question)
			} else if (action === 'answer') {
				await button('Send').click()
				await page.getByRole('link', { name: '1.158 s', exact: true }).waitFor()
				await page.getByText('Review simulation notes').click()
				await page.mouse.move(0, 0)
				await page.setViewportSize({ width: 1080, height: 1080 })
				await page.screenshot({ path: 'screenshots/coach.png', animations: 'disabled' })
				await page.setViewportSize(viewport)
			} else {
				await page.getByRole('link', { name: '1.158 s', exact: true }).click()
				await expect(canvas).toHaveAttribute('data-phone', '139')
				await expect(canvas).toHaveAttribute('data-wide', '139')
			}
			await page.mouse.move(0, 0)
			const path = framePath()
			await page.screenshot({ path, quality: 95, animations: 'disabled' })
			for (let i = 1; i < hold; i++) await link(path, framePath())
			continue
		}
		if (view === 'Phone' && from === 0) await phone()
		for (let frame = from; frame < to; frame += step) {
			await seek(frame)
			if (view === 'Inset') await expect(canvas).toHaveAttribute('data-wide', String(frame))
			await page.screenshot({
				path: framePath(),
				quality: 95,
				animations: 'disabled',
			})
		}
	}
	await expect(page.locator('.status')).toHaveText(fixture.result)
	await page.keyboard.press('Escape')
	await page.setViewportSize({ width: 1920, height: 1080 })
	const center = { x: 420, y: 0, width: 1080, height: 1080 }
	for (const [name, frame, angle] of [
		['kickflip', 115, 0],
		['reverse', 121, 180],
	]) {
		await button(`${angle}°`).click()
		await expect(canvas).toHaveAttribute('data-tripod', String(angle))
		await phone()
		await still(name, frame, center)
		await page.keyboard.press('Escape')
	}
	await button('0°').click()
	await button('New take').click()
	await expect(page.locator('.toolbar')).toContainText('Take 02')
	await seek(180)
	await expect(page.locator('.camera-label')).toContainText('Under-rotation')
	await phone()
	await still('step-off', 180, { ...center, x: 610 })
	expect(errors).toEqual([])
	await page.close()
	await browser.close()
	const encode = (...args) =>
		execFileSync('ffmpeg', [
			'-loglevel',
			'error',
			'-y',
			'-framerate',
			'30',
			'-i',
			join(frames, '%03d.jpg'),
			...args,
		])
	encode(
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
		'17',
		'-movflags',
		'+faststart',
		'media/preview.mp4',
	)
	encode(
		'-vf',
		'fps=10,scale=800:450:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3',
		'-loop',
		'0',
		'media/preview.gif',
	)
	await writeFile(
		'media/capture.json',
		`${JSON.stringify(
			{
				fixture,
				viewport,
				sourceHz: 120,
				fps: 30,
				frames: count,
				segments,
				chrome: browser.version(),
			},
			null,
			2,
		)}\n`,
	)
} finally {
	if (browser.isConnected()) await browser.close()
	await server.close()
	await rm(frames, { recursive: true, force: true })
}
