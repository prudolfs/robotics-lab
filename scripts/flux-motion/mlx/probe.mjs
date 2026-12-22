import { homedir } from 'node:os'
import { join } from 'node:path'

const url = 'http://127.0.0.1:8098'
const key = Bun.file(join(homedir(), '.cache/flux-motion/mlx.key'))
export async function request(path, data) {
	const res = await fetch(url + path, {
		method: data ? 'POST' : 'GET',
		headers: {
			Authorization: `Bearer ${(await key.text()).trim()}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify(data),
		signal: AbortSignal.timeout(data ? 120000 : 5000),
		redirect: 'error',
	})
	if (!res.ok) throw Error(await res.text())
	return res.json()
}

// Use the Phone segment's edit list to recover the original take timestamps.
export async function frames(id = process.argv.includes('--crash') ? 'crash' : 'clean') {
	if (!Bun.which('ffmpeg')) throw Error('Install FFmpeg to run the video check.')
	const dir = join(import.meta.dir, '../../../docs/flux-motion/phase2.7')
	const attemptId = { crash: 7, nollie: 9, short: 2 }[id]
	const crash = Boolean(attemptId)
	const {
		segments,
		sourceHz,
		frames: count,
	} = await Bun.file(join(dir, crash ? 'motion.json' : 'capture.json')).json()
	const timeline = segments.flatMap(({ view, from, to, step, attempt }) =>
		Array.from({ length: Math.ceil((to - from) / step) }, (_, i) =>
			view === 'Phone' && (!crash || attempt === attemptId) ? from + i * step : null,
		),
	)
	if (timeline.length !== count) throw Error('Capture timeline does not match the frame count')
	const samples =
		id === 'approach' ? [0, 8, 16, 24, 32, 40, 52, 60] : [60, 86, 108, 132, 140, 156, 180, 216]
	const indices = samples.map((frame) => {
		const index = timeline.indexOf(frame)
		if (index < 0) throw Error(`Missing phone frame ${frame}`)
		return index
	})
	function extract(indices, filter, text) {
		if (id === 'hidden')
			filter = `drawbox=x=0:y=ih*0.32:w=iw:h=ih*0.68:color=black:t=fill,${filter}`
		if (id === 'nollie') filter = `crop=1280:720:160:90,${filter}`
		const image = Bun.spawnSync([
			'ffmpeg',
			'-v',
			'error',
			'-i',
			join(dir, crash ? 'motion.mp4' : 'kickflip.mp4'),
			'-vf',
			`select=${indices.map((i) => `eq(n\\,${i})`).join('+')},${filter}`,
			'-frames:v',
			'1',
			'-f',
			'image2pipe',
			'-c:v',
			'png',
			'-',
		])
		if (!image.success || !image.stdout.length)
			throw Error(`Frame extraction failed: ${image.stderr}`)
		return [
			{
				type: 'text',
				text,
			},
			{
				type: 'image_url',
				image_url: { url: `data:image/png;base64,${image.stdout.toString('base64')}` },
			},
		]
	}
	const times = samples.map((frame) => (frame / sourceHz).toFixed(3))
	if (process.argv.includes('--grid'))
		return extract(
			indices,
			'scale=384:216,tile=2x4',
			`Eight frames in reading order from top left to bottom right. Times in seconds: ${times.join(', ')}.`,
		)
	return indices.flatMap((index, i) => extract([index], 'scale=512:288', `${times[i]} s`))
}

async function main() {
	const health = await request('/health')
	if (!health.model_ready)
		throw Error(
			!Object.keys(health.preload_failures).length
				? 'Model loading. Retry shortly.'
				: JSON.stringify(health.preload_failures),
		)
	process.stdout.write(`Ready: ${health.loaded_model}\n`)
	if (process.argv.includes('--status')) return

	process.stdout.write('Experimental output. Check against the replay before using any advice.\n')
	async function ask(content) {
		const start = performance.now()
		const result = await request('/v1/chat/completions', {
			model: health.loaded_model,
			messages: [{ role: 'user', content }],
			max_tokens: 72,
			stop: ['\n'],
			temperature: 0.3,
			repetition_penalty: 1.15,
			stream: false,
		})
		const answer = result.choices[0].message.content?.trim()
		if (!answer) throw Error('Empty model reply')
		process.stdout.write(`${Math.round(performance.now() - start)} ms ${answer}\n`)
		return answer
	}
	const observation = await ask([
		...(await frames()),
		{
			type: 'text',
			text: 'Watch this flatground skateboarding sequence. Look closely at both shoes and the deck in the last two frames. If the skater rides away on the board after a trick, say landed. If separated from the board, say bailed. If no trick, say no attempt. If unclear, say unsure. Answer in one line with the label, timestamp and visible evidence.',
		},
	])
	await ask(
		'Coach the skateboarder directly in one sentence under 15 words. Give one practical next cue based only on this observation. ' +
			observation,
	)
}
if (import.meta.main)
	main().catch((error) => {
		console.error(
			error.code === 'ECONNREFUSED' || error.code === 'ENOENT'
				? 'Local model unavailable. Run pnpm start:flux:mlx in another terminal.'
				: error.message,
		)
		process.exitCode = 1
	})
