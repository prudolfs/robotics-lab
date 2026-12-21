import { writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

const out = new URL('../../docs/flux-motion/phase0/', import.meta.url)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
try {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
	const url = new URL('?probe', server.resolvedUrls.local[0]).href
	const errors = []
	page.on('pageerror', (e) => errors.push(e.message))
	page.on('console', (m) => {
		if (['warning', 'error'].includes(m.type())) process.stderr.write(m.text())
	})
	await page.goto(url)
	await page.waitForFunction(
		() => window.probe?.ready || document.querySelector('output').value.includes('unavailable'),
		null,
		{ timeout: 20000 },
	)
	const gpu = await page.evaluate(async () => {
		const info = (await navigator.gpu?.requestAdapter())?.info
		return {
			vendor: info?.vendor,
			architecture: info?.architecture,
			fallback: info?.isFallbackAdapter,
			ready: window.probe?.ready,
		}
	})
	expect(gpu.ready).toBe(true)
	expect(gpu.fallback).toBe(false)
	for (const [name, time, bail] of [
		['pop', 0.75, false],
		['flip', 0.975, false],
		['catch', 1.16, false],
		['land', 1.4, false],
		['bail', 1.4, true],
	]) {
		await page.evaluate((args) => Object.assign(window.probe, args), { time, bail, frames: [] })
		await page.waitForFunction(() => window.probe.frames.length >= 3)
		const phone = await page.evaluate(() => window.phone())
		await writeFile(new URL(`${name}-phone.png`, out), Buffer.from(phone.split(',')[1], 'base64'))
		await page.screenshot({ path: new URL(`${name}-wide.png`, out).pathname })
	}
	const timings = []
	for (const dual of [false, true]) {
		await page.evaluate(
			(dual) => Object.assign(window.probe, { dual, time: null, frames: [], submission: [] }),
			dual,
		)
		await page.waitForFunction(() => window.probe.frames.length >= 210)
		const values = await page.evaluate(() =>
			window.probe.frames.slice(30, 210).sort((a, b) => a - b),
		)
		const cpu = await page.evaluate(() =>
			window.probe.submission.slice(30, 210).sort((a, b) => a - b),
		)
		timings.push({
			dual,
			submissionMedianMs: cpu[89],
			submissionP95Ms: cpu[170],
			mean: values.reduce((a, b) => a + b) / values.length,
			p50: values[89],
			p95: values[170],
		})
	}
	await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }))
	await page.reload()
	await expect(page.locator('output')).toContainText('WebGPU unavailable')
	await expect(page.locator('canvas')).toHaveCount(0)
	const report = {
		chrome: browser.version(),
		gpu,
		backend: 'WebGPU',
		missingGpu: await page.locator('output').innerText(),
		timings,
	}
	expect(errors).toEqual([])
	await writeFile(new URL('results.json', out), `${JSON.stringify(report, null, 2)}\n`)
} finally {
	await browser.close()
	await server.close()
}
