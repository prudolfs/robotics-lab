import { Euler, Quaternion, Vector3 } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import manifest from '../../../assets/flux-motion/manifest.json'
import { contact, sample } from './motion'
import { bails, defaults, endFrame, fps, makeTake, settings } from './simulation'
import { profiles, tricks } from './tricks'

describe.each(tricks)('%s', (trick) => {
	for (const stance of settings.shape.stance.options) {
		for (const setup of settings.shape.setup.options) {
			it(`${stance} ${setup} • landing and all bails`, () => {
				const config = { ...defaults, trick, setup, stance }
				const profile = profiles[trick]
				const take = makeTake({ ...config, chance: 100 }, 1)
				expect(take.events[2].frame).toBe(profile.catchFrame)
				const strike = sample(86 / fps, null, config)
				const side = strike.roles.popSide
				const board = manifest.board
				const d = board.length / 2 - board.kickStart
				const slope = side > 0 ? board.noseSlope : board.tailSlope
				const tip = new Vector3(
					(side * board.length) / 2,
					(slope * d * d) / (d + board.kickEase) - 0.001,
					0,
				)
				tip.applyEuler(new Euler(0, 0, strike.pitch))
				expect(tip.y + strike.height).toBeCloseTo(0, 5)
				expect(contact(strike, side).y).toBeLessThan(contact(strike, -side).y)
				if (profile.roll) {
					const snap = sample((profile.start + 9) / fps, null, config)
					const foot = contact(snap, -side)
					expect((foot.x - snap.deckX) * -side).toBeGreaterThan(board.length / 2)
					expect(foot.z * profile.roll).toBeGreaterThan(board.width / 2)
					expect(Math.abs(contact(snap, side).z)).toBeLessThan(Math.abs(foot.z))
				}
				for (const bail of [null, ...bails]) {
					for (let frame = 0; frame <= endFrame(bail); frame++) {
						const p = sample(frame / fps, bail, config)
						const board = new Quaternion().setFromEuler(new Euler(p.roll, p.yaw, p.pitch, 'YZX'))
						for (const center of Object.values(manifest.board.wheels)) {
							const bottom =
								new Vector3().fromArray(center).applyQuaternion(board).y +
								p.height -
								manifest.board.wheelRadius
							if (!(bottom >= -0.003)) throw Error(`wheel below floor ${frame}: ${bottom}`)
						}
						const inverse = board.invert()
						for (const s of [-1, 1]) {
							const foot = contact(p, s)
							if (!(foot.y >= 0)) throw Error(`invalid sole at ${frame}`)
							const local = foot
								.clone()
								.sub(new Vector3(p.deckX, p.height, 0))
								.applyQuaternion(inverse)
							if (
								frame <= 84 ||
								(s === p.roles.popSide && frame <= 86) ||
								(frame >= profile.catchFrame &&
									(!bail ||
										((bail === 'Crash' || bail === 'Shoulder flip') && frame <= 156) ||
										(bail === 'Kick-away' && frame <= profile.catchFrame + 2)))
							) {
								const beforePop = frame <= 86
								const popping = s === p.roles.popSide
								const target = beforePop
									? popping
										? s > 0
											? manifest.board.contacts.nose
											: manifest.board.contacts.pop
										: profile.roll < 0
											? [0.132, manifest.board.gripY, -0.074]
											: manifest.board.contacts.guide
									: [Math.abs(manifest.board.wheels.Roller0[0]), manifest.board.gripY]
								if (
									Math.abs(local.y - target[1]) > 0.0001 ||
									Math.abs(local.z - (target[2] ?? 0)) > 0.001 ||
									Math.abs((beforePop ? s * local.x : Math.abs(local.x)) - target[0]) > 0.0001
								)
									throw Error(`lost contact at ${frame}`)
							}
							if (Math.abs(local.x) < 0.39 && Math.abs(local.z) < 0.11 && Math.abs(local.y) < 0.01)
								throw Error(`sole in deck at ${frame} (${s}, ${bail})`)
							if (bail && frame >= (bail === 'Shoulder flip' ? 255 : 176) && foot.y !== 0)
								throw Error('missed floor')
						}
					}
					const finish = sample(endFrame(bail) / fps, bail, config)
					const short = bail === 'Under-rotation'
					expect(finish.roll).toBeCloseTo(profile.roll * (short ? 1 : 2) * Math.PI)
					if (!bail)
						expect(finish.yaw).toBeCloseTo(profile.spin * 2 * Math.PI * finish.roles.travel)
					if (bail) expect(Math.abs(finish.deckX - finish.x)).toBeGreaterThan(0.4)
					else expect(finish.deckX).toBe(finish.x)
				}
			})
		}
	}
})

it.each(
	settings.shape.setup.options,
)('flips sideways over the shoulder and plants both feet in %s', (setup) => {
	const pose = (frame: number) => sample(frame / fps, 'Shoulder flip', { ...defaults, setup })
	const impact = pose(218)
	expect(impact.recovery?.height).toBeGreaterThan(0.48)
	expect(impact.recovery?.angle).toBeCloseTo(Math.PI, 3)
	let previous = 0
	for (let frame = 156; frame <= 288; frame++) {
		const angle = pose(frame).recovery?.angle ?? -1
		expect(angle).toBeGreaterThanOrEqual(previous)
		previous = angle
	}
	expect(previous).toBeCloseTo(2 * Math.PI, 1)
	expect(pose(201).recovery?.angle).toBeGreaterThan(1)
	expect(pose(241).recovery?.angle).toBeGreaterThan(1.5 * Math.PI)
	const finish = pose(336)
	expect(finish.recovery?.height).toBeGreaterThan(0.8)
	expect((finish.x - impact.x) * finish.roles.travel).toBeGreaterThan(0.6)
	for (const side of [-1, 1]) {
		expect(contact(impact, side).y).toBeGreaterThan(1)
		expect(contact(pose(255), side).distanceTo(contact(finish, side))).toBeLessThan(0.001)
	}
})
