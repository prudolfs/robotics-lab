import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { type Mesh, type Object3D, Quaternion, Vector3 } from 'three/webgpu'
import manifest from '../../../assets/flux-motion/manifest.json'
import { defaults, fps, resolve, type Settings } from './simulation'
import { profiles } from './tricks'

const { sin, cos, PI, max, min } = Math
const ramp = (t: number, a: number, b: number) => min(1, max(0, (t - a) / (b - a)))
function ease(t: number, a: number, b: number) {
	const u = ramp(t, a, b)
	return u * u * (3 - 2 * u)
}
export function sample(t: number, bail: boolean, config: Settings = defaults) {
	const roles = resolve(config)
	const profile = profiles[config.trick]
	const frame = t * fps
	const air = ramp(frame, 86, 156)
	const lift = 4 * air * (1 - air)
	const miss = bail ? ease(frame, 122, 165) : 0
	const x = 1.6 * (t - 1)
	const progress = ramp(frame, profile.start, profile.catchFrame)
	const turn = 0.58 * progress + 0.42 * ease(progress, 0, 1)
	const rotation = sin(PI * turn)
	const side = -roles.popSide
	const pop = profile.spin
		? 0.41 * sin(PI * ramp(frame, 78, 101))
		: 0.58 * sin(PI * ramp(frame, 78, 111))
	const pitch = side * (pop + profile.tilt * rotation ** 2)
	const height = 0.09 + 0.447 * lift + 0.268 * sin(pop) * (1 - ease(frame, 86, 109))
	const spin = profile.spin * roles.travel
	const flick = sin(PI * ramp(frame, profile.start - 4, profile.catchFrame))
	const crouch = sin(PI * ease(frame, 32, 99)) + 0.82 * sin(PI * ease(frame, 143, 218))
	return {
		roles,
		profile,
		frame,
		lift,
		miss,
		height,
		pitch,
		flick,
		crouch,
		rotation,
		lane: config.lane === 'Center' ? manifest.lane.center : manifest.lane.far,
		x: roles.travel * (bail ? min(x, 0.6) - 0.48 * miss : x),
		deckX: roles.travel * (x + 0.48 * miss),
		yaw: 2 * PI * spin * turn,
		roll: 2 * PI * profile.roll * turn,
		scoop: spin * rotation,
	}
}
type Pose = ReturnType<typeof sample>
function shoePitch(p: Pose) {
	return p.pitch * (1 - ease(p.frame, p.profile.start - 3, p.profile.start + 9))
}
export function contact(p: Pose, s: number) {
	const pop = s === p.roles.popSide
	const offset = s * (pop ? manifest.board.contacts.pop[0] : manifest.board.contacts.guide[0])
	const sign = p.roles.travel * s
	const step = p.miss ? ease(p.frame, 141, sign > 0 ? 158 : 165) : 0
	// Keep the sole above the high edge through vertical flips. Separate the feet before a missed catch.
	// The guide foot crosses the rising nose on shove-its and reversed scoops.
	const early =
		p.profile.spin && !pop
			? 0.067 * sin(PI * ramp(p.frame, p.profile.start - 3, p.profile.start + 16))
			: 0
	const clearance = (0.17 + 0.235 * p.profile.tilt) * sin(PI * 0.5 * p.flick) + early
	const angle = shoePitch(p)
	const y = p.height + manifest.board.gripY + offset * sin(angle) + clearance
	const exit = p.miss ? ease(p.frame, 122, 149) : 0
	return new Vector3(
		p.x +
			offset * cos(angle) +
			s * (0.077 * p.flick + 0.058 * p.miss) +
			step * (p.roles.travel * 0.12 - p.x + s * 0.058 * (1 - p.miss)),
		max(0, y + 0.105 * sin(PI * p.miss)) * (1 - step),
		(pop ? -0.12 * s * p.scoop : p.profile.roll * 0.17 * p.flick) + exit * (0.52 + s * 0.116),
	)
}
const down = new Vector3(0, -1, 0)
const bind = new Quaternion(1, 0, 0, 0)
function segment(node: Object3D, start: Vector3, end: Vector3, length: number, bone = false) {
	const dir = end.clone().sub(start)
	node.position.copy(start)
	node.scale.y = dir.length() / length
	node.quaternion.setFromUnitVectors(down, dir.normalize())
	if (bone) node.quaternion.multiply(bind)
}

export function skater(source: Object3D) {
	const root = clone(source)
	function node(name: string) {
		const obj = root.getObjectByName(name)
		if (!obj) throw Error(`Missing rig control ${name}`)
		return obj
	}
	const jacket = node('Jacket'),
		head = node('Head'),
		deck = node('Board')
	const folds = jacket.children
		.map((child) => (child as Mesh).morphTargetInfluences)
		.filter((v) => v !== undefined)
	const wheels = Object.keys(manifest.board.wheels).map(node)
	const sides = ['A', 'B'].map((suffix, i) => ({
		s: i * 2 - 1,
		shoe: node(`Sneaker${suffix}`),
		thigh: node(`Thigh${suffix}`),
		shin: node(`Shin${suffix}`),
		arm: node(`Sleeve${suffix}`),
		fore: node(`Cuff${suffix}`),
	}))
	function apply(p: Pose) {
		const { x, lift, miss, crouch, roles } = p
		root.scale.z = roles.face
		root.position.z = p.lane
		// Mirror the motion without reversing the underside lettering.
		deck.scale.z = roles.face
		deck.position.set(p.deckX, p.height, 0)
		deck.rotation.set(p.roll, p.yaw, p.pitch, 'YZX')
		for (const wheel of wheels) wheel.rotation.z = -p.deckX / manifest.board.wheelRadius
		const hip = 0.945 + 0.294 * lift - 0.295 * crouch - 0.074 * miss
		const z = miss * 0.51 - 0.069 * crouch
		const lean = 0.17 + 0.73 * crouch + 0.21 * lift + 0.16 * miss
		const twist = 0.34 * roles.travel - 0.31 * p.scoop
		jacket.rotation.set(lean, twist, roles.travel * 0.046 * crouch, 'XYZ')
		jacket.position.set(x, hip, z)
		for (const fold of folds) fold[0] = min(1, 0.24 + 0.73 * crouch + 0.72 * lift + 0.14 * miss)
		head.position.set(0, 0.653, 0.056).applyQuaternion(jacket.quaternion).add(jacket.position)
		head.rotation.set(
			0.24 + 0.27 * lift + 0.15 * crouch,
			(0.94 - 0.46 * lift) * roles.travel,
			-0.07 * roles.travel,
			'YXZ',
		)
		for (const { s, shoe, thigh, shin, arm, fore } of sides) {
			const sole = contact(p, s)
			shoe.position.copy(sole)
			shoe.rotation.set(
				0.24 * p.profile.roll * p.flick,
				0.19 * s + 0.26 * p.scoop,
				shoePitch(p),
				'ZXY',
			)
			const ankle = new Vector3(0, 0.064, -0.037).applyQuaternion(shoe.quaternion).add(sole)
			const joint = new Vector3(s * 0.105, 0, 0)
				.applyQuaternion(jacket.quaternion)
				.add(jacket.position)
			const axis = ankle.clone().sub(joint)
			const bend = Math.sqrt(max(0, 0.413 ** 2 - axis.lengthSq() / 4))
			axis.normalize()
			const pole = new Vector3(s * (0.47 + 0.14 * lift) - 0.16 * roles.travel, 0, 0.88)
			pole.addScaledVector(axis, -pole.dot(axis)).normalize()
			const knee = joint.clone().lerp(ankle, 0.5).addScaledVector(pole, bend)
			segment(thigh, joint, knee, 0.4, true)
			segment(shin, knee, ankle, 0.4, true)
			const shoulder = new Vector3(s * 0.206, 0.386 + s * roles.travel * 0.025 * lift, 0)
				.applyQuaternion(jacket.quaternion)
				.add(jacket.position)
			const reach =
				0.19 +
				1.29 * lift +
				0.47 * miss +
				0.33 * crouch +
				s * roles.travel * (0.16 + 0.24 * p.flick)
			const elbow = shoulder
				.clone()
				.add(
					new Vector3(s * 0.31 * sin(reach), -0.31 * cos(reach), -0.064 - 0.05 * s * roles.travel),
				)
			const wrist = elbow
				.clone()
				.add(
					new Vector3(
						s * 0.237 * sin(reach - 0.35 - s * roles.travel * 0.19),
						-0.24 * cos(reach - 0.35 - s * roles.travel * 0.19),
						0.159,
					),
				)
			segment(arm, shoulder, elbow, 0.3)
			segment(fore, elbow, wrist, 0.29)
			fore.rotateY(s * (0.34 + 0.58 * lift))
		}
	}
	return { root, apply }
}
