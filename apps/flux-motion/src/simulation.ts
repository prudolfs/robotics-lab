import { z } from 'zod'
import { profiles, tricks } from './tricks'
export const fps = 120
export const end = 2 * fps
export const settings = z.object({
	stance: z.enum(['Regular', 'Goofy']),
	setup: z.enum(['Normal', 'Nollie', 'Switch', 'Fakie']),
	trick: z.enum(tricks),
	chance: z.int().min(0).max(100),
	lane: z.enum(['Center', 'Far side']),
	tripod: z.enum(['Side on', 'Diagonal']),
})
export type Settings = z.infer<typeof settings>
export const defaults: Settings = {
	stance: 'Regular',
	setup: 'Normal',
	trick: 'Kickflip',
	chance: 75,
	lane: 'Center',
	tripod: 'Side on',
}
export function resolve({ stance, setup }: Pick<Settings, 'stance' | 'setup'>) {
	const regular = (stance === 'Regular') !== (setup === 'Switch')
	const front = regular ? 'Left' : 'Right'
	const back = regular ? 'Right' : 'Left'
	const nose = setup === 'Nollie'
	const travel = setup === 'Fakie' ? -1 : 1
	return {
		front,
		back,
		travel,
		face: regular ? 1 : -1,
		pop: nose ? 'Nose' : 'Tail',
		popSide: nose ? 1 : -1,
		popFoot: nose ? front : back,
		flickFoot: nose ? back : front,
		lead: travel === 1 ? front : back,
	}
}
export const frameSchema = z.int().min(0).max(end)
const event = z.object({
	name: z.enum(['Pop', 'Scoop', 'Flick', 'Catch', 'Step off', 'Land', 'Bail']),
	frame: frameSchema,
})
export const takeSchema = z.object({
	version: z.literal(1),
	motion: z.literal('flatground-3'),
	asset: z.literal('garage-5'),
	seed: z.uint32(),
	attempt: z.int().positive(),
	settings,
	result: z.enum(['Landed', 'Bailed']),
	wide: z.literal('Garage'),
	events: z.array(event),
})
export type Take = z.infer<typeof takeSchema>
export function makeTake(input: Settings, attempt: number, seed = 435) {
	const config = settings.parse(input)
	// Mix the take index into a 32-bit seed once. Division keeps the draw below one.
	let n = seed + Math.imul(attempt, 0x9e3779b9)
	n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
	n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
	const draw = ((n ^ (n >>> 16)) >>> 0) / 4294967296
	const profile = profiles[config.trick]
	const land = draw < config.chance / 100
	return takeSchema.parse({
		version: 1,
		motion: 'flatground-3',
		asset: 'garage-5',
		seed,
		attempt,
		settings: config,
		wide: 'Garage',
		result: land ? 'Landed' : 'Bailed',
		events: [
			{ name: 'Pop', frame: 86 },
			{ name: profile.spin ? 'Scoop' : 'Flick', frame: profile.start },
			{ name: land ? 'Catch' : 'Step off', frame: land ? profile.catchFrame : 123 },
			{ name: land ? 'Land' : 'Bail', frame: land ? 156 : 165 },
		],
	})
}
export function advance(frame: number, remainder: number, seconds: number, speed: number) {
	const elapsed = remainder + seconds * fps * speed
	const ticks = Math.floor(elapsed + 1e-9)
	const next = Math.min(end, frame + ticks)
	return { frame: next, remainder: next === end ? 0 : elapsed - ticks, playing: next < end }
}
