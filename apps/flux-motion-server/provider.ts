import { homedir } from 'node:os'
import { join } from 'node:path'
export type Generate = (
	prompt: string,
	signal: AbortSignal,
	emit: (text: string) => void,
) => Promise<void>
export const generate: Generate = async (prompt, signal, emit) => {
	const key = await Bun.file(join(homedir(), '.cache/flux-motion/mlx.key')).text()
	const headers = { Authorization: `Bearer ${key.trim()}`, 'Content-Type': 'application/json' }
	const options = {
		signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
		headers,
		redirect: 'error' as const,
	}
	const base = 'http://127.0.0.1:8098'
	const health = (await (await fetch(`${base}/health`, options)).json()) as {
		model_ready: boolean
		loaded_model: string
	}
	if (!health.model_ready || !health.loaded_model.includes('Qwen3-VL-2B-Instruct-4bit'))
		throw Error('Start the local model')
	const res = await fetch(`${base}/v1/chat/completions`, {
		...options,
		method: 'POST',
		body: JSON.stringify({
			model: health.loaded_model,
			messages: [{ role: 'user', content: prompt }],
			stream: true,
			max_tokens: 160,
			temperature: 0.3,
			repetition_penalty: 1.15,
		}),
	})
	if (!res.ok || !res.body) throw Error('Unavailable')
	let pending = ''
	for await (const piece of res.body.pipeThrough(new TextDecoderStream())) {
		const lines = (pending + piece).split('\n')
		pending = lines.pop() ?? ''
		for (const line of lines) {
			if (!line.startsWith('data:')) continue
			const data = line.slice(5).trim()
			if (data === '[DONE]') return
			const text = JSON.parse(data).choices?.[0]?.delta?.content
			if (typeof text === 'string' && text) emit(text)
		}
	}
	throw Error('Interrupted')
}
