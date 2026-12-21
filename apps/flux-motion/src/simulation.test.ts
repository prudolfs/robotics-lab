import { describe, expect, it } from 'vitest'
import bailed from './fixtures/bail.json'
import landed from './fixtures/land.json'
import { sample } from './motion'
import { usePlayer } from './player'
import { advance, defaults, end, fps, makeTake, resolve, settings, takeSchema } from './simulation'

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
		expect(Math.sign(sample(0.75, false, config).pitch)).toBe(pop === 'Tail' ? 1 : -1)
		expect(Math.sign(sample(1.7, false, config).x)).toBe(travel)
		expect(sample(1.16, false, config).roll).toBeCloseTo(-2 * Math.PI)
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
	const last = sample(1.5, fixture.result === 'Bailed', fixture.settings)
	expect(last.x === last.deckX).toBe(fixture.result === 'Landed')
	expect(takeSchema.safeParse({ ...data, version: 2 }).success).toBe(false)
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
