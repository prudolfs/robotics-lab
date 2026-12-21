import { Euler, Quaternion, Vector3 } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import manifest from '../../../assets/flux-motion/manifest.json'
import { contact, sample } from './motion'
import { defaults, end, fps, makeTake, settings } from './simulation'
import { profiles, tricks } from './tricks'

describe.each(tricks)('%s', (trick) => {
	for (const stance of settings.shape.stance.options) {
		for (const setup of settings.shape.setup.options) {
			it(`${stance} ${setup} • land and step off`, () => {
				const config = { ...defaults, trick, setup, stance }
				const profile = profiles[trick]
				const take = makeTake({ ...config, chance: 100 }, 1)
				expect(take.events[2].frame).toBe(profile.catchFrame)
				for (const bail of [false, true]) {
					for (let frame = 0; frame <= end; frame++) {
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
							if (frame < 78 || (!bail && frame >= profile.catchFrame)) {
								if (
									Math.abs(local.y - 0.015) > 0.0001 ||
									Math.abs(local.z) > 0.001 ||
									Math.abs(local.x) > 0.28
								)
									throw Error(`lost contact at ${frame}`)
							}
							if (Math.abs(local.x) < 0.39 && Math.abs(local.z) < 0.11 && Math.abs(local.y) < 0.01)
								throw Error(`sole in deck at ${frame} (${s}, ${bail})`)
							if (bail && frame >= 165 && foot.y !== 0) throw Error('missed floor')
						}
					}
					const finish = sample(2, bail, config)
					expect(finish.roll).toBeCloseTo(profile.roll * 2 * Math.PI)
					expect(finish.yaw).toBeCloseTo(profile.spin * 2 * Math.PI * finish.roles.travel)
					expect(Math.abs(finish.deckX - finish.x)).toBeCloseTo(bail ? 1.96 : 0)
				}
			})
		}
	}
})
