import { z } from 'zod'
import { profiles, tricks } from './tricks'
export const fps = 120
export const end = 2 * fps
export const settings = z.object({
	stance: z.enum(['Regular', 'Goofy']),
	setup: z.enum(['Normal', 'Nollie', 'Switch', 'Fakie']),
	trick: z.enum(tricks),
	chance: z.int().min(0).max(100),
	lane: z.enum(['Left', 'Center', 'Right']),
	tripod: z.int().min(0).max(360),
})
export type Settings = z.infer<typeof settings>
export const defaults: Settings = {
	stance: 'Regular',
	setup: 'Normal',
	trick: 'Kickflip',
	chance: 75,
	lane: 'Center',
	tripod: 0,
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
const recoveryEnd = 336
export const frameSchema = z.int().min(0).max(recoveryEnd)
export const bails = ['Under-rotation', 'Kick-away', 'Shoulder flip', 'Crash'] as const
export type Bail = (typeof bails)[number]
export const endFrame = (bail: Bail | null) => (bail === 'Shoulder flip' ? recoveryEnd : end)
const event = z.object({
	name: z.enum([
		'Pop',
		'Slide',
		'Scoop',
		'Flick',
		'Catch',
		'Step off',
		'Kick away',
		'Slip',
		'Hands',
		'Elbows',
		'Flip',
		'Feet down',
		'Recover',
		'Land',
		'Bail',
	]),
	frame: frameSchema,
})
export const takeSchema = z
	.object({
		version: z.literal(2),
		bail: z.enum(bails).nullable(),
		motion: z.literal('flatground-4'),
		asset: z.literal('garage-6'),
		seed: z.uint32(),
		attempt: z.int().positive(),
		settings,
		result: z.enum(['Landed', 'Bailed']),
		wide: z.literal('Garage'),
		events: z.array(event),
	})
	.refine(
		(t) => (t.bail === null) === (t.result === 'Landed'),
		'Outcome and bail animation must agree',
	)
export type Take = z.infer<typeof takeSchema>
// Use separate seeded draws for success and choreography so changing the
// probability does not bias the kind of miss or reroll a replay.
function draw(seed: number, attempt: number) {
	let n = seed + Math.imul(attempt, 0x9e3779b9)
	n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
	n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
	return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32
}
export const crashFrames = { hands: 188, seat: 197, elbows: 209 } as const
export function makeTake(input: Settings, attempt: number, seed = 435) {
	const config = settings.parse(input)
	const profile = profiles[config.trick]
	const variants = config.trick === 'Ollie' ? bails.slice(1) : bails
	const bail =
		draw(seed, attempt) < config.chance / 100
			? null
			: variants[Math.floor(draw(seed + 0x85ebca6b, attempt) * variants.length)]
	const land = bail === null
	return takeSchema.parse({
		version: 2,
		bail,
		motion: 'flatground-4',
		asset: 'garage-6',
		seed,
		attempt,
		settings: config,
		wide: 'Garage',
		result: land ? 'Landed' : 'Bailed',
		events: [
			{ name: 'Pop', frame: 86 },
			{ name: profile.spin ? 'Scoop' : profile.roll ? 'Flick' : 'Slide', frame: profile.start },
			bail === 'Under-rotation'
				? { name: 'Step off', frame: 123 }
				: { name: 'Catch', frame: profile.catchFrame },
			...(bail === 'Shoulder flip'
				? [
						{ name: 'Bail', frame: 174 },
						{ name: 'Flip', frame: 218 },
						{ name: 'Feet down', frame: 255 },
						{ name: 'Recover', frame: 311 },
					]
				: [
						...(bail === 'Kick-away'
							? [{ name: 'Kick away', frame: profile.catchFrame + 2 }]
							: bail === 'Crash'
								? [
										{ name: 'Slip', frame: 156 },
										{ name: 'Hands', frame: crashFrames.hands },
									]
								: []),
						{
							name: land ? 'Land' : 'Bail',
							frame: land
								? 156
								: bail === 'Crash'
									? crashFrames.seat
									: bail === 'Kick-away'
										? 173
										: 165,
						},
						...(bail === 'Crash' ? [{ name: 'Elbows', frame: crashFrames.elbows }] : []),
					]),
		],
	})
}
export function advance(
	frame: number,
	remainder: number,
	seconds: number,
	speed: number,
	bail: Bail | null = null,
) {
	const limit = endFrame(bail)
	const elapsed = remainder + seconds * fps * speed
	const ticks = Math.floor(elapsed + 1e-9)
	const next = Math.min(limit, frame + ticks)
	return { frame: next, remainder: next === limit ? 0 : elapsed - ticks, playing: next < limit }
}
