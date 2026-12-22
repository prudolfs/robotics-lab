import { cases, recognition, rubric, technique } from '../../../apps/flux-motion-server/lessons'
import { frames, request } from './probe.mjs'

const mode = process.argv[2]
if (!['idle', 'active', 'magnitude', 'qwen4'].includes(mode))
	throw Error('Select idle, active, magnitude or qwen4')
const magnitude = mode === 'magnitude' || mode === 'qwen4'
const model =
	mode === 'qwen4'
		? 'hf:ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF/Qwen4-35B-A3B-GSQ-RCO-IQ2_S-00001-of-00002.gguf'
		: magnitude
			? 'hf:lmstudio-community/Qwen3.5-2B-GGUF/Qwen3.5-2B-Q4_K_M.gguf'
			: (await request('/health')).loaded_model
if (magnitude) {
	const available = await (await fetch('http://127.0.0.1:10100/inference/v1/models')).json()
	if (
		!available.data.some(
			(entry) => entry.id === model && entry.architecture.input_modalities.includes('image'),
		)
	)
		throw Error(`Load the vision model in Magnitude first: ${model}`)
}
async function compare(path: string, payload: unknown) {
	const response = await fetch(`http://127.0.0.1:10100/inference${path}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(payload),
		signal: AbortSignal.timeout(240000),
	})
	if (!response.ok) throw Error((await response.text()).slice(0, 400))
	return response.json()
}
async function ask(content: unknown) {
	const start = performance.now()
	const res = await (magnitude ? compare : request)('/v1/chat/completions', {
		model,
		messages: [{ role: 'user', content }],
		temperature: 0.3,
		repetition_penalty: 1.15,
		max_tokens: 104,
		stream: false,
		...(magnitude ? { reasoning_effort: 'none' } : {}),
	})
	return { ms: Math.round(performance.now() - start), text: res.choices[0].message.content }
}
const results = []
for (const item of cases) {
	const phone = await ask([...(await frames(item.id)), { type: 'text', text: recognition }])
	const lesson = (notes: string) => ask([rubric, technique, 'Review this take.', notes].join('\n'))
	const simulation = await lesson(item.notes)
	const recorded = await lesson(phone.text)
	results.push({ ...item, phone, simulation, recorded })
	await Bun.write(
		`docs/flux-motion/phase3/${process.argv[2]}.json`,
		JSON.stringify(results, null, 2),
	)
}
