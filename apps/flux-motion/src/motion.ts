import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
	BoxGeometry,
	CapsuleGeometry,
	CylinderGeometry,
	Group,
	Mesh,
	MeshStandardMaterial,
	SphereGeometry,
	Vector3,
} from 'three/webgpu'

import { defaults, resolve, type Settings } from './simulation'

const { sin, cos, PI, max, min } = Math
const ramp = (t: number, a: number, b: number) => min(1, max(0, (t - a) / (b - a)))
export function sample(t: number, bail: boolean, config: Settings = defaults) {
	const roles = resolve(config)
	const air = ramp(t, 0.72, 1.3)
	const lift = 4 * air * (1 - air)
	const miss = bail ? ramp(t, 1.02, 1.37) : 0
	const x = 1.6 * (t - 1)
	const pitch = 0.63 * sin(PI * ramp(t, 0.65, 0.93))
	return {
		roles,
		lane: config.lane === 'Center' ? 0 : -0.42,
		x: roles.travel * (bail ? min(x, 0.592) - 0.55 * miss : x),
		deckX: roles.travel * (x + 0.45 * miss * miss),
		miss,
		pitch: -roles.popSide * pitch,
		height: 0.09 + 0.49 * lift + 0.32 * sin(pitch) * (1 - ramp(t, 0.72, 0.95)),
		roll: -2 * PI * ramp(t, 0.8, 1.15),
		lift,
		crouch: sin(PI * ramp(t, 0.32, 0.82)) + 0.82 * sin(PI * ramp(t, 1.18, 1.68)),
		flick: sin(PI * ramp(t, 0.77, 1.16)),
	}
}

export function proxy() {
	const root = new Group()
	const navy = 0x203047,
		ink = 0x151b26,
		shirt = 0xf95c24,
		skin = 0xc68157
	function part(
		geometry: BoxGeometry | CylinderGeometry | SphereGeometry | CapsuleGeometry,
		color: number,
		parent = root,
	) {
		const m = new Mesh(geometry, new MeshStandardMaterial({ color }))
		parent.add(m)
		return m
	}
	const deck = new Group()
	root.add(deck)
	part(new RoundedBoxGeometry(0.81, 0.021, 0.22, 3, 0.01), 0xffb521, deck)
	part(new RoundedBoxGeometry(0.79, 0.006, 0.21, 2, 0.003), ink, deck).position.y = 0.013
	for (const sign of [-1, 1]) {
		part(new BoxGeometry(0.045, 0.044, 0.18), 0x637386, deck).position.set(sign * 0.265, -0.035, 0)
		for (const side of [-1, 1]) {
			const wheel = part(new CylinderGeometry(0.03, 0.03, 0.037, 16), 0xfff3cf, deck)
			wheel.rotation.x = PI / 2
			wheel.position.set(sign * 0.265, -0.06, side * 0.091)
		}
	}
	const torso = part(new CapsuleGeometry(0.183, 0.26), shirt)
	torso.scale.set(1.13, 1, 0.75)
	const head = part(new SphereGeometry(0.127), skin)
	const cap = part(new SphereGeometry(0.138, 24, 12, 0, PI * 2, 0, PI / 2), navy)
	const brim = part(new RoundedBoxGeometry(0.18, 0.022, 0.18), navy)
	const up = new Vector3(0, 1, 0)
	function limb(radius: number, color: number) {
		const mesh = part(new CylinderGeometry(radius * 0.86, radius, 1, 12), color)
		return (a: Vector3, b: Vector3) => {
			mesh.position.lerpVectors(a, b, 0.5)
			mesh.scale.y = a.distanceTo(b)
			mesh.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
		}
	}
	const sides = [-1, 1].map((s) => ({
		s,
		thigh: limb(0.107, navy),
		calf: limb(0.084, navy),
		sleeve: limb(0.077, shirt),
		arm: limb(0.049, skin),
		hand: part(new SphereGeometry(0.061), skin),
		knee: part(new SphereGeometry(0.092), navy),
		shoe: part(new RoundedBoxGeometry(0.126, 0.096, 0.279, 3, 0.035), 0xfff9e9),
	}))
	function apply(p: ReturnType<typeof sample>) {
		const { x, lift, crouch, miss, pitch, flick } = p
		root.scale.z = p.roles.face
		root.position.z = p.lane
		deck.position.set(p.deckX, p.height, 0)
		deck.rotation.set(p.roll, 0, pitch, 'ZXY')
		const hip = 0.978 + 0.32 * lift - 0.31 * crouch - 0.1 * miss
		const z = miss * 0.51
		const lean = 0.18 + crouch * 0.68 + 0.27 * lift + 0.31 * miss
		torso.rotation.x = lean
		torso.position.set(x, hip + 0.28 * cos(lean), z + 0.28 * sin(lean))
		head.position.set(
			x + p.roles.travel * 0.045,
			hip + 0.61 * cos(lean) + 0.065,
			z + 0.61 * sin(lean),
		)
		cap.position.copy(head.position).y += 0.038
		brim.position.copy(cap.position).add(new Vector3(p.roles.travel * 0.105, 0, 0.063))
		for (const { s, thigh, calf, knee, shoe, sleeve, arm, hand } of sides) {
			const offset = s * ((s === p.roles.popSide ? 0.275 : 0.218) + 0.086 * flick + 0.095 * miss)
			const foot = new Vector3(
				x + offset * cos(pitch),
				p.height + 0.065 + offset * sin(pitch) + 0.134 * flick - 0.106 * miss,
				z + 0.045 + (s !== p.roles.popSide ? -0.19 * flick : 0.03 * flick) + s * 0.14 * miss,
			)
			shoe.position.copy(foot)
			shoe.rotation.set(0, 0.15 * s, pitch)
			const joint = new Vector3(x + s * 0.11, hip, z)
			const bend = Math.sqrt(max(0, 0.451 ** 2 - joint.distanceToSquared(foot) / 4))
			knee.position.lerpVectors(joint, foot, 0.5).add(new Vector3(s * 0.54 * bend, 0, 0.84 * bend))
			thigh(joint, knee.position)
			calf(knee.position, foot)
			const shoulder = new Vector3(x + s * 0.17, hip + 0.43 * cos(lean), z + 0.43 * sin(lean))
			const reach = 0.26 + lift * 1.35 + 0.66 * miss + 0.35 * crouch
			const elbow = shoulder
				.clone()
				.add(new Vector3(s * 0.32 * sin(reach), -0.32 * cos(reach), -0.045))
			hand.position.copy(elbow).add(new Vector3(s * 0.28 * sin(reach), -0.28 * cos(reach), 0.17))
			sleeve(shoulder, elbow)
			arm(elbow, hand.position)
		}
	}
	return { root, apply }
}
