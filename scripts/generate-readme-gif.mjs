#!/usr/bin/env node
// Captures five apps and samples the Flux Motion preview, then atomically replaces the README GIF.
// Run from any directory: node scripts/generate-readme-gif.mjs [output.gif]
import { spawn, spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { chromium, expect } from '../apps/slam-demo/node_modules/@playwright/test/index.mjs'

const root = resolve(import.meta.dirname, '..')
const output = resolve(root, process.argv[2] ?? 'docs/readme-header.gif')
const count = Number(process.env.E2E_FRAME_COUNT ?? 8)
const frameMs = Number(process.env.E2E_FRAME_MS ?? 900)
const width = Number(process.env.WIDTH ?? 1200)
const fps = Number(process.env.FRAMERATE ?? 1000 / frameMs)
if (
	!Number.isInteger(count) ||
	count < 4 ||
	count > 60 ||
	!Number.isFinite(frameMs) ||
	frameMs < 100 ||
	!Number.isInteger(width) ||
	width < 320 ||
	width > 2560 ||
	!Number.isFinite(fps) ||
	fps <= 0 ||
	fps > 30
) {
	throw Error('Use 4–60 frames per app, >=100 ms between frames, 320–2560 px width, and 0–30 fps.')
}
function run(command, args, options = {}) {
	const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options })
	if (result.error) throw result.error
	if (result.status !== 0) throw Error(`${command} exited with ${result.status}`)
}
run('ffmpeg', ['-version'], { stdio: 'ignore' })
await mkdir(resolve(root, '.temp'), { recursive: true })
await mkdir(dirname(output), { recursive: true })
const temporary = await mkdtemp(resolve(root, '.temp/readme-header-'))
const frames = resolve(temporary, 'frames')
await mkdir(frames)
const framePath = (index) => resolve(frames, `frame-${String(index).padStart(4, '0')}.png`)

async function captureApp(app, port, capture, env = process.env) {
	const cwd = resolve(root, 'apps', app)
	process.stdout.write(`Building and capturing ${app}…\n`)
	run('pnpm', ['build'], { cwd })
	const server = spawn(
		process.execPath,
		[
			resolve(cwd, 'node_modules/vite/bin/vite.js'),
			'preview',
			'--host',
			'127.0.0.1',
			'--port',
			String(port),
			'--strictPort',
		],
		{ cwd, stdio: 'inherit', env },
	)
	const closed = new Promise((resolve) => server.once('exit', resolve))
	let serverError
	server.on('error', (error) => {
		serverError = error
	})
	let browser
	try {
		const url = `http://127.0.0.1:${port}`
		const deadline = Date.now() + 30000
		while (true) {
			if (serverError) throw serverError
			if (server.exitCode !== null) throw Error(`${app} preview failed to start`)
			try {
				if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) break
			} catch {}
			if (Date.now() > deadline) throw Error(`${app} preview timed out`)
			await new Promise((resolve) => setTimeout(resolve, 200))
		}
		browser = await chromium.launch({
			channel: process.env.BROWSER_CHANNEL ?? 'chrome',
			headless: true,
			args: [
				'--enable-unsafe-webgpu',
				...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
			],
		})
		const page = await browser.newPage({
			viewport: { width: 1280, height: 720 },
			deviceScaleFactor: 1,
			colorScheme: 'dark',
		})
		const errors = []
		page.on('pageerror', (error) => errors.push(error.message))
		await page.goto(url)
		await page.locator('canvas').first().waitFor()
		await page.evaluate(() => document.fonts.ready)
		await capture(page)
		if (errors.length) throw Error(`${app}: ${errors.join('\n')}`)
	} finally {
		await browser?.close()
		server.kill('SIGTERM')
		await closed
	}
}

try {
	process.stdout.write('Capturing robot simulator…\n')
	run(
		'pnpm',
		[
			'-C',
			'apps/simulator',
			'exec',
			'playwright',
			'test',
			'--config',
			resolve(root, 'apps/simulator/screenshots/playwright.config.ts'),
			'--project',
			'chromium',
		],
		{
			env: {
				...process.env,
				E2E_FRAMES_DIR: frames,
				E2E_FRAME_COUNT: String(count),
				E2E_FRAME_MS: String(frameMs),
			},
		},
	)
	await captureApp('drone-mission-planner', 4194, async (page) => {
		await expect(page.getByRole('button', { name: 'Arm', exact: true })).toBeEnabled()
		await page.getByRole('button', { name: 'Arm', exact: true }).click()
		await page.getByRole('button', { name: 'Start', exact: true }).click()
		await page.waitForTimeout(2500)
		for (let i = 0; i < count; i++) {
			if (i === Math.floor(count / 2)) {
				await page.getByRole('button', { name: 'Chase camera', exact: true }).click()
				await page.waitForTimeout(1000)
			}
			await page.waitForTimeout(frameMs)
			await page.screenshot({ path: framePath(count + i) })
		}
	})
	await captureApp('slam-demo', 4195, async (page) => {
		await expect(page.getByRole('button', { name: 'Run inspection', exact: true })).toBeEnabled()
		await page.getByLabel('Sensor timing').selectOption('lockstep')
		await page.getByRole('button', { name: 'Run inspection', exact: true }).click()
		await expect
			.poll(
				async () =>
					Number(
						(await page.getByTestId('sensor-frame').textContent()).match(/Pair\s+(\d+)/)?.[1] ?? 0,
					),
				{ timeout: 30000 },
			)
			.toBeGreaterThan(20)
		const views = ['Overview', 'Follow robot', 'Robot eye', 'Workbench']
		let lastView
		for (let i = 0; i < count; i++) {
			const view = views[Math.floor((i * views.length) / count)]
			if (view !== lastView) {
				const button = page.getByRole('button', { name: view, exact: true })
				await button.click()
				await expect(button).toHaveAttribute('aria-pressed', 'true')
				await page.waitForTimeout(1200)
				lastView = view
			}
			await page.waitForTimeout(frameMs)
			await page.screenshot({ path: framePath(count * 2 + i) })
		}
	})
	await captureApp('warehouse-demo', 4184, async (page) => {
		await expect(page.getByTestId('renderer-status')).toContainText('WEBGPU ACTIVE')
		await expect(page.getByRole('button', { name: 'Start delivery' })).toBeEnabled()
		await page.getByLabel('Playback speed').selectOption('8')
		await page.getByRole('button', { name: 'Start delivery' }).click()
		const views = ['Overview', 'Dock', 'Follow forklift', 'Rack']
		let lastView
		for (let i = 0; i < count; i++) {
			const view = views[Math.floor((i * views.length) / count)]
			if (view !== lastView) {
				await page.getByRole('button', { name: view }).click()
				await page.waitForTimeout(350)
				lastView = view
			}
			await page.waitForTimeout(frameMs)
			await page.screenshot({ path: framePath(count * 3 + i) })
		}
	})
	// A separate empty-artifact service keeps the showcase reproducible without local weights.
	run('pnpm', ['-C', 'apps/greenhouse-server', 'setup'])
	const greenhouse = spawn(
		resolve(root, 'apps/greenhouse-server/.venv/bin/python'),
		['-m', 'uvicorn', 'greenhouse.api.main:app', '--host', '127.0.0.1', '--port', '8009'],
		{
			cwd: resolve(root, 'apps/greenhouse-server'),
			stdio: 'inherit',
			env: {
				...process.env,
				GREENHOUSE_DATASET_DIR: resolve(temporary, 'datasets'),
				GREENHOUSE_TRAINING_DIR: resolve(temporary, 'training'),
				GREENHOUSE_MISSION_DIR: resolve(temporary, 'missions'),
				GREENHOUSE_ALLOWED_ORIGINS: 'http://127.0.0.1:4196',
			},
		},
	)
	const greenhouseClosed = new Promise((resolve) => greenhouse.once('exit', resolve))
	try {
		const deadline = Date.now() + 30000
		while (true) {
			if (greenhouse.exitCode !== null) throw Error('Greenhouse API exited before capture')
			try {
				if ((await fetch('http://127.0.0.1:8009/api/v1/greenhouse/health')).ok) break
			} catch {}
			if (Date.now() > deadline) throw Error('Greenhouse API startup timed out')
			await new Promise((resolve) => setTimeout(resolve, 200))
		}
		await captureApp(
			'greenhouse-demo',
			4196,
			async (page) => {
				await expect(page.getByTestId('renderer-status')).toHaveText('WebGPU active')
				await expect(
					page.getByRole('button', { name: 'Start collection', exact: true }),
				).toBeEnabled()
				await page.getByRole('button', { name: 'Start collection', exact: true }).click()
				await page.waitForTimeout(2500)
				for (let i = 0; i < count; i++) {
					if (i === Math.floor(count / 2))
						await page.getByRole('button', { name: 'Follow', exact: true }).click()
					await page.waitForTimeout(frameMs)
					await page.screenshot({ path: framePath(count * 4 + i) })
				}
			},
			{ ...process.env, GREENHOUSE_SERVER_ORIGIN: 'http://127.0.0.1:8009' },
		)
	} finally {
		greenhouse.kill('SIGTERM')
		await greenhouseClosed
	}
	// Give the editor, Coach and slow replay equal weight despite the long reading pause.
	const flux = resolve(root, 'apps/flux-motion/media')
	const capture = JSON.parse(await readFile(resolve(flux, 'capture.json'), 'utf8'))
	const editor = capture.segments[0]
	const startCoach = (editor.to - editor.from) / editor.step
	const startPhone = startCoach + capture.segments.slice(1, 4).reduce((sum, s) => sum + s.frames, 0)
	const samples = []
	for (const [start, end, size] of [
		[0, startCoach, Math.round(count / 3)],
		[startCoach, startPhone, count - 2 * Math.round(count / 3)],
		[startPhone, capture.frames, Math.round(count / 3)],
	]) {
		for (let i = 0; i < size; i++)
			samples.push(Math.floor(start + ((i + 0.5) * (end - start)) / size))
	}
	run('ffmpeg', [
		'-loglevel',
		'error',
		'-i',
		resolve(flux, 'preview.mp4'),
		'-vf',
		`select='${samples.map((n) => `eq(n,${n})`).join('+')}',scale=1280:720:flags=lanczos`,
		'-fps_mode',
		'passthrough',
		'-start_number',
		String(count * 5),
		resolve(frames, 'frame-%04d.png'),
	])
	if ((await readdir(frames)).filter((name) => name.endsWith('.png')).length !== count * 6)
		throw Error('Incomplete project capture')
	const palette = resolve(temporary, 'palette.png')
	const staged = resolve(temporary, 'header.gif')
	const input = [
		'-hide_banner',
		'-loglevel',
		'error',
		'-y',
		'-framerate',
		String(fps),
		'-i',
		resolve(frames, 'frame-%04d.png'),
	]
	run('ffmpeg', [
		...input,
		'-vf',
		// A fully opaque palette and complete frames keep project transitions consistent in README viewers.
		`scale=${width}:-2:flags=lanczos,palettegen=stats_mode=full:reserve_transparent=0`,
		'-frames:v',
		'1',
		palette,
	])
	run('ffmpeg', [
		...input,
		'-i',
		palette,
		'-filter_complex',
		`[0:v]scale=${width}:-2:flags=lanczos[x];[x][1:v]paletteuse=dither=sierra2_4a`,
		'-gifflags',
		'0',
		'-loop',
		'0',
		staged,
	])
	const localPreview = resolve(temporary, 'greenhouse-preview.gif')
	run('ffmpeg', [
		'-hide_banner',
		'-loglevel',
		'error',
		'-y',
		'-framerate',
		String(fps),
		'-start_number',
		String(count * 4),
		'-i',
		resolve(frames, 'frame-%04d.png'),
		'-i',
		palette,
		'-filter_complex',
		`[0:v]scale=${width}:-2:flags=lanczos[x];[x][1:v]paletteuse=dither=sierra2_4a`,
		'-frames:v',
		String(count),
		'-gifflags',
		'0',
		'-loop',
		'0',
		localPreview,
	])
	const localMedia = resolve(root, 'apps/greenhouse-demo/media')
	await mkdir(localMedia, { recursive: true })
	const localVideo = resolve(temporary, 'greenhouse-preview.mp4')
	run('ffmpeg', [
		'-hide_banner',
		'-loglevel',
		'error',
		'-y',
		'-i',
		localPreview,
		'-vf',
		'fps=30,format=yuv420p',
		'-c:v',
		'libx264',
		'-crf',
		'18',
		'-movflags',
		'+faststart',
		localVideo,
	])
	await rename(localPreview, resolve(localMedia, 'preview.gif'))
	await rename(localVideo, resolve(localMedia, 'preview.mp4'))
	await writeFile(
		resolve(localMedia, 'preview.json'),
		`${JSON.stringify(
			{
				source: 'Same Greenhouse frames as docs/readme-header.gif',
				controller: 'scripted_reference',
				firstGlobalFrame: count * 4,
				frames: count,
				fps,
				width,
				video: { file: 'preview.mp4', source: 'preview.gif', fps: 30 },
			},
			null,
			2,
		)}\n`,
	)
	await rename(staged, output)
	await writeFile(
		`${output.replace(/\.gif$/i, '')}.json`,
		`${JSON.stringify(
			{
				width,
				frames: count * 6,
				fps,
				projects: [
					'simulator',
					'drone-mission-planner',
					'slam-demo',
					'warehouse-demo',
					'greenhouse-demo',
					'flux-motion',
				].map((name, i) => ({
					name,
					firstFrame: i * count,
					frames: count,
				})),
			},
			null,
			2,
		)}\n`,
	)
	process.stdout.write(`Wrote ${output}: ${count * 6} frames across all six projects.\n`)
} finally {
	await rm(temporary, { recursive: true, force: true })
}
