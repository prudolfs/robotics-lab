import { describe, expect, it } from 'vitest'
import bailed from './fixtures/bail.json'
import landed from './fixtures/land.json'
import { sample } from './motion'
import { usePlayer } from './player'
import {
	advance,
	bails,
	defaults,
	end,
	fps,
	makeTake,
	resolve,
	settings,
	takeSchema,
} from './simulation'

describe('deck and foot roles', () => {
	it.each([
		['Regular', 'Normal', 'Left', 'Right', 'Tail', 1, 1],
		['Regular', 'Nollie', 'Left', 'Left', 'Nose', 1, 1],
		['Regular', 'Switch', 'Right', 'Left', 'Tail', 1, -1],
		['Regular', 'Fakie', 'Right', 'Right', 'Tail', -1, 1],
		['Goofy', 'Normal', 'Right', 'Left', 'Tail', 1, -1],
		['Goofy', 'Nollie', 'Right', 'Right', 'Nose', 1, -1],
		['Goofy', 'Switch', 'Left', 'Right', 'Tail', 1, 1],
		['Goofy', 'Fakie', 'Left', 'Left', 'Tail', -1, -1],
	] as const)('%s %s', (stance, setup, lead, popFoot, pop, travel, face) => {
		const config = { ...defaults, stance, setup }
		const roles = resolve(config)
		expect(roles).toMatchObject({ lead, popFoot, pop, travel, face })
		expect(roles.flickFoot).not.toBe(popFoot)
		expect(Math.sign(sample(0.75, null, config).pitch)).toBe(pop === 'Tail' ? 1 : -1)
		expect(Math.sign(sample(1.7, null, config).x)).toBe(travel)
		expect(sample(1.16, null, config).roll).toBeCloseTo(-2 * Math.PI)
	})
})
it('enforces integer probabilities and both endpoints', () => {
	for (const chance of [-1, 0.5, 101])
		expect(settings.safeParse({ ...defaults, chance }).success).toBe(false)
	for (let i = 1; i <= 128; i++) {
		expect(makeTake({ ...defaults, chance: 0 }, i).result).toBe('Bailed')
		expect(makeTake({ ...defaults, chance: 100 }, i).result).toBe('Landed')
	}
})
it.each([landed, bailed])('reproduces $result from its reviewed fixture', (data) => {
	const fixture = takeSchema.parse(data)
	expect(makeTake(fixture.settings, fixture.attempt, fixture.seed)).toEqual(fixture)
	const last = sample(1.5, fixture.bail, fixture.settings)
	expect(last.x === last.deckX).toBe(fixture.result === 'Landed')
	expect(takeSchema.safeParse({ ...data, version: 1 }).success).toBe(false)
})
it('advances whole simulation frames at different display rates', () => {
	for (const hz of [30, 60, 90, 144]) {
		let clock = { frame: 0, remainder: 0, playing: true }
		for (let i = 0; i < hz; i++) clock = advance(clock.frame, clock.remainder, 1 / hz, 0.25)
		expect(clock.frame).toBe(fps / 4)
		expect(advance(clock.frame, 0, 3, 1)).toEqual({ playing: false, frame: end, remainder: 0 })
	}
})
it('retains the snapshot through seek and replay', () => {
	const player = usePlayer.getState()
	const draft = { ...defaults, chance: 0 }
	player.start(draft)
	const snapshot = usePlayer.getState().take
	draft.chance = 100
	player.seek(123)
	player.replay()
	player.tick(1)
	expect(usePlayer.getState()).toMatchObject({
		frame: 120,
		take: { result: 'Bailed', settings: { chance: 0 } },
	})
	expect(usePlayer.getState().take).toBe(snapshot)
	player.start(draft)
	expect(usePlayer.getState().take.attempt).toBe(snapshot.attempt + 1)
})

it('picks repeatable, varied misses independently of the success threshold', () => {
	const misses = new Set()
	for (let i = 1; i <= 128; i++) {
		const take = makeTake({ ...defaults, chance: 0 }, i)
		const mixed = makeTake(defaults, i)
		if (mixed.result === 'Bailed') expect(mixed.bail).toBe(take.bail)
		misses.add(take.bail)
		expect(takeSchema.safeParse({ ...take, result: 'Landed' }).success).toBe(false)
	}
	expect(misses).toEqual(new Set(bails))
})
it('moves the live camera without rerolling or seeking', () => {
	const player = usePlayer.getState()
	player.start({ ...defaults, chance: 0 })
	player.seek(145)
	const { take } = usePlayer.getState()
	player.place({ lane: 'Right', tripod: 237 })
	expect(usePlayer.getState()).toMatchObject({
		frame: 145,
		playing: false,
		take: { ...take, settings: { ...take.settings, lane: 'Right', tripod: 237 } },
	})
	expect(settings.safeParse({ ...defaults, tripod: 361 }).success).toBe(false)
})
