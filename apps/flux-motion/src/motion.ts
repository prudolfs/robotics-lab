import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { type Mesh, type Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three/webgpu'
import manifest from '../../../assets/flux-motion/manifest.json'
import { type Bail, crashFrames, defaults, fps, resolve, type Settings } from './simulation'
import { profiles } from './tricks'

const { sin, cos, PI, max, min } = Math
const ramp = (t: number, a: number, b: number) => min(1, max(0, (t - a) / (b - a)))
function ease(t: number, a: number, b: number) {
	const u = ramp(t, a, b)
	return u * u * (3 - 2 * u)
}
// The leading shoulder takes the weight while the hips and heels pass over it.
// Frame, hip X/Y, lateral rotation, sole X/Y, torso pitch, sole Z, foot rotation.
// Unwrapped angles keep the flip moving through a full revolution.
const flipKeys = [
	[156, 0.48, 0.9, 0, 0.48, 0.105, 0.4, 0, 0],
	[174, 0.68, 0.59, 0.53, 0.59, 0, 0.58, 0.34, 0],
	[189, 0.84, 0.395, 1.12, 0.54, 0, 0.33, 0.32, 0],
	[200, 0.949, 0.401, 1.96, 0.41, 0.183, 0.5, 0.3, 0.68],
	[210, 1.108, 0.498, 2.52, 0.59, 0.773, 0.72, 0.26, 1.92],
	[218, 1.31, 0.514, Math.PI, 1.12, 1.14, 0.8, 0.24, 2.85],
	[226, 1.5, 0.481, 3.8, 1.78, 1.01, 0.77, 0.24, 3.74],
	[235, 1.689, 0.382, 4.52, 2.12, 0.59, 0.55, 0.31, 4.62],
	[246, 1.81, 0.256, 5.23, 2.16, 0.152, 0.39, 0.39, 5.68],
	[255, 1.885, 0.29, 5.72, 2.05, 0, 0.61, 0.47, 2 * PI],
	[270, 1.983, 0.392, 6.11, 2.05, 0, 0.92, 0.47, 2 * PI],
	[288, 2.02, 0.68, 6.32, 2.05, 0, 0.72, 0.47, 2 * PI],
	[311, 2.06, 0.837, 6.35, 2.05, 0, 0.33, 0.47, 2 * PI],
	[336, 2.05, 0.85, 6.3, 2.05, 0, 0.21, 0.47, 2 * PI],
]
function shoulderFlip(frame: number) {
	let i = 0
	while (i < flipKeys.length - 2 && frame >= flipKeys[i + 1][0]) i++
	const a = flipKeys[i],
		b = flipKeys[i + 1]
	const t = ramp(frame, a[0], b[0])
	// Monotone cubic tangents keep the foot plants fixed without stopping
	// angular momentum at every intermediate pose.
	function curve(column: number) {
		const slope = (k: number) => flipKeys[k + 1][column] - flipKeys[k][column]
		const tangent = (k: number) => {
			if (!k || k === flipKeys.length - 1) return 0
			const l = slope(k - 1),
				r = slope(k)
			return l * r > 0 ? (2 * l * r) / (l + r) : 0
		}
		return (
			a[column] +
			slope(i) * t * t * (3 - 2 * t) +
			t * (1 - t) * ((1 - t) * tangent(i) - t * tangent(i + 1))
		)
	}
	return {
		x: curve(1),
		height: curve(2),
		angle: curve(3),
		sole: curve(4),
		lift: curve(5),
		pitch: curve(6),
		depth: curve(7),
		shoe: curve(8),
		blend: ease(frame, 156, 184),
		tuck: ease(frame, 184, 211) * (1 - ease(frame, 237, 270)),
		turn: ease(frame, 156, 174),
		plant: ease(frame, 163, 187) * (1 - ease(frame, 193, 214)),
	}
}

const deckShape = manifest.board
const axle = Math.abs(deckShape.wheels.Roller0[0])
const axleDepth = -deckShape.wheels.Roller0[1]
const halfLength = deckShape.length / 2
// The axle stays supported until the raised end touches the ground.
// Solve the angle once for each end, including the underside thickness.
function strike(slope: number) {
	const rise = kickHeight(halfLength, slope) - 0.001
	const a = halfLength - axle
	const b = axleDepth + rise
	return Math.atan2(b, a) + Math.asin(deckShape.wheelRadius / Math.hypot(a, b))
}
function kickHeight(x: number, slope: number) {
	const d = max(0, x - deckShape.kickStart)
	return (slope * d * d) / (d + deckShape.kickEase)
}
const noseStrike = strike(deckShape.noseSlope)
const tailStrike = strike(deckShape.tailSlope)
const pivotHeight = (angle: number) =>
	axle * sin(angle) + axleDepth * cos(angle) + deckShape.wheelRadius
// Hands brake the slide before the pelvis drops and the elbows fold.
// Distances are in metres, relative to the lane in the rider's local frame.
function backCrash(frame: number) {
	const reach = ease(frame, 158, crashFrames.hands)
	const palms = ease(frame, 167, 185)
	const impact = ease(frame, crashFrames.hands, crashFrames.seat)
	const elbows = ease(frame, crashFrames.hands, crashFrames.elbows)
	const settle = ease(frame, 210, 239)
	const compress = sin(PI * ramp(frame, crashFrames.seat, crashFrames.elbows))
	return { reach, palms, impact, elbows, settle, compress }
}
export function sample(t: number, bail: Bail | null, config: Settings = defaults) {
	const roles = resolve(config)
	const profile = profiles[config.trick]
	const frame = t * fps
	const air = ramp(frame, 86, 156)
	const lift = 4 * air * (1 - air)
	const short = bail === 'Under-rotation'
	const kick = bail === 'Kick-away'
	const crash = bail === 'Crash'
	const recovery = bail === 'Shoulder flip' && frame >= 156 ? shoulderFlip(frame) : null
	const release = kick ? profile.catchFrame + 2 : crash || bail === 'Shoulder flip' ? 156 : 122
	const miss = bail ? ease(frame, release, crash ? crashFrames.seat : kick ? 173 : 165) : 0
	const fall = crash ? miss : 0
	const back = crash && frame > 156 ? backCrash(frame) : null
	const x = 1.6 * (t - 1)
	const progress = ramp(frame, profile.start, profile.catchFrame)
	const turn = 0.58 * progress + 0.42 * ease(progress, 0, 1)
	const rotation = sin(PI * turn)
	const side = -roles.popSide
	const strikeAngle = roles.popSide > 0 ? noseStrike : tailStrike
	const pop = strikeAngle * ease(frame, 77, 86) * (1 - ease(frame, 86, profile.spin ? 101 : 109))
	const pitch = side * (pop + profile.tilt * rotation ** 2)
	// An incomplete flip lands on the kicks. A shove-it skids on its wheels.
	const shortTurn = short ? 0.5 * ease(progress, 0, 0.92) + 0.062 * sin(PI * progress) ** 2 : turn
	const impact = short && profile.roll ? manifest.board.invertedY : 0.09
	const bounce = short
		? 0.041 * sin(PI * ramp(frame, 156, 171)) + 0.012 * sin(PI * ramp(frame, 171, 180))
		: 0
	const height =
		frame <= 86
			? pivotHeight(pop)
			: 0.09 +
				0.38 * lift +
				(pivotHeight(strikeAngle) - 0.09) * (1 - air) +
				(impact - 0.09) * ease(frame, 137, 156) +
				bounce
	const spin = profile.spin * roles.travel
	const straight = config.trick === 'Ollie'
	const flick = straight ? 0 : sin(PI * ramp(frame, max(86, profile.start - 4), profile.catchFrame))
	// Drag up the grip, snap off the corner, then retract over the bolts.
	// The working end follows the pop foot, independent of travel direction.
	const slide = profile.roll || straight ? ease(frame, 84, profile.start + 3) : 0
	const snap = profile.roll
		? ease(frame, profile.start - 3, profile.start + 9) *
			(1 - ease(frame, profile.start + 11, profile.catchFrame - 5))
		: 0
	// Set the flicking foot diagonally on the heel-side rail until the snap.
	const kickSetup = profile.roll < 0 ? 1 - ease(frame, profile.start - 3, profile.start + 9) : 0
	const crouch = sin(PI * ease(frame, 32, 99)) + 0.82 * sin(PI * ease(frame, 143, 218))
	const riderX = recovery
		? recovery.x
		: crash
			? min(x, 0.69)
			: kick
				? min(x, 0.56)
				: short
					? min(x, 0.46)
					: x
	// Momentum carries the board out from under the feet. A rejected
	// catch kicks it backward, while a slip sends it down the lane.
	const deckTravel = recovery
		? 0.48 - 2.65 * ramp(frame, 156, 336)
		: kick
			? x - 3 * ramp(frame, release, 240)
			: crash
				? x + 1.12 * ramp(frame, 156, 240)
				: short
					? min(x, 0.48) + 0.42 * miss
					: x
	return {
		roles,
		back,
		recovery,
		straight,
		bail,
		fall,
		release,
		profile,
		frame,
		lift,
		miss,
		height,
		pitch,
		flick,
		slide,
		snap,
		kickSetup,
		crouch,
		rotation,
		lane:
			config.lane === 'Center'
				? manifest.lane.center
				: config.lane === 'Left'
					? manifest.lane.left
					: manifest.lane.right,
		x: roles.travel * riderX,
		deckX: roles.travel * deckTravel,
		yaw:
			2 * PI * spin * (profile.roll ? turn : shortTurn) +
			roles.travel * (kick ? 0.32 : crash ? -0.14 : 0.18) * miss,
		roll: 2 * PI * profile.roll * shortTurn,
		scoop: spin * rotation,
	}
}
type Pose = ReturnType<typeof sample>
function placement(p: Pose, s: number) {
	const pop = s === p.roles.popSide
	const release = ease(p.frame, 86, p.profile.start + 7)
	const recover = ease(p.frame, p.profile.start + 4, p.profile.catchFrame - 6)
	const slide = deckShape.contacts.guide[0] - 0.032 * p.kickSetup + 0.127 * p.slide
	const start = s > 0 ? deckShape.contacts.nose : deckShape.contacts.pop
	const distance = pop
		? start[0] * (1 - release) + axle * release
		: slide * (1 - recover) + axle * recover + 0.147 * p.snap
	const slope = s > 0 ? deckShape.noseSlope : deckShape.tailSlope
	const d = max(0, distance - deckShape.kickStart)
	const tangent = slope * (1 - (deckShape.kickEase / (d + deckShape.kickEase)) ** 2)
	const angle = p.straight
		? p.pitch
		: p.pitch * (1 - ease(p.frame, max(86, p.profile.start - 3), p.profile.start + 9))
	const bend = pop ? 1 - release : 1 - p.snap
	return {
		distance,
		angle,
		grip: deckShape.gripY + kickHeight(distance, slope) * bend,
		pitch: angle + s * Math.atan(tangent) * bend,
	}
}
export function contact(p: Pose, s: number) {
	const pop = s === p.roles.popSide
	const { distance, grip, angle } = placement(p, s)
	const offset = s * distance
	const sign = p.roles.travel * s
	if (p.recovery) {
		const r = p.recovery
		const split = 0.216 - 0.046 * r.turn
		const lift = r.lift === 0 ? 0 : r.lift - sign * split * sin(r.shoe)
		return new Vector3(
			p.roles.travel * r.sole + s * split * cos(r.shoe),
			max(0, lift) + (p.frame < 174 ? 0.088 * sin(PI * ramp(p.frame, 156, 174)) ** 2 : 0),
			r.depth - sign * 0.083 * r.turn,
		)
	}
	const kick = p.bail === 'Kick-away'
	const crash = p.bail === 'Crash'
	const step = p.miss
		? ease(
				p.frame,
				crash ? 165 : kick ? 151 : 141,
				(crash ? 176 : kick ? 173 : 165) - (sign > 0 ? 7 : 0),
			)
		: 0
	// Keep the sole above the high edge through vertical flips. Separate the feet before a missed catch.
	// The guide foot crosses the rising nose on shove-its and reversed scoops.
	const early =
		p.profile.spin && !pop
			? 0.067 * sin(PI * ramp(p.frame, p.profile.start - 3, p.profile.start + 16))
			: 0
	// Keep the sliding shoe brushing the grip up to the flick. Scoop tricks
	// need earlier clearance because the far rail sweeps underneath it.
	const leave = pop || p.profile.spin ? 1 : ease(p.frame, p.profile.start - 1, p.profile.start + 5)
	const clearance = (0.17 + 0.235 * p.profile.tilt) * sin(PI * 0.5 * p.flick) * leave + early

	const y =
		p.height +
		grip * cos(angle) +
		offset * sin(angle) +
		clearance +
		(pop
			? (p.straight ? 0.036 : 0.085) *
				ease(p.frame, 86, 98) *
				(1 - ease(p.frame, 104, p.profile.catchFrame))
			: 0.06 * p.snap)
	const exit = p.miss ? ease(p.frame, p.release, crash ? 183 : kick ? 161 : 149) : 0
	if (crash && p.frame >= 156) {
		const slide = ease(p.frame, 156, 189)
		return new Vector3(
			p.roles.travel * (0.48 + 0.38 * slide) + offset + s * 0.08 * slide,
			(0.09 + grip + 0.14 * step) * (1 - step),
			ease(p.frame, 156, 171) * (0.32 + s * 0.044),
		)
	}
	const plant = kick ? 0.56 : 0.46
	const push = kick && sign < 0 ? sin(PI * ramp(p.frame, p.release, 169)) : 0
	return new Vector3(
		p.x +
			offset * cos(angle) -
			grip * sin(angle) +
			s * ((pop ? 0.046 : 0.022) * p.flick + 0.058 * p.miss) +
			step * (p.roles.travel * plant - p.x + s * 0.058 * (1 - p.miss)) -
			p.roles.travel * 0.17 * push,
		max(0, y + (kick ? 0.135 : 0.105) * sin(PI * p.miss)) * (1 - step),
		(pop
			? -0.12 * s * p.scoop
			: -0.074 * p.kickSetup + p.profile.roll * (0.18 * p.snap + 0.055 * p.flick)) +
			exit * ((kick ? 0.48 : 0.52) + s * 0.116),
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
	// Skinned trousers travel outside their bind-pose bounds during the flip.
	root.traverse((part) => {
		if (part instanceof SkinnedMesh) part.frustumCulled = false
	})
	function node(name: string) {
		const obj = root.getObjectByName(name)
		if (!obj) throw Error(`Missing rig control ${name}`)
		return obj
	}
	const jacket = node('Jacket'),
		head = node('Head'),
		neck = node('Jacket_d79981'),
		seat = node('Seat'),
		deck = node('Board')
	const seated = seat.children
		.map((mesh) => (mesh as Mesh).morphTargetInfluences)
		.filter((v) => v !== undefined)
	const folds = jacket.children
		.map((child) => (child as Mesh).morphTargetInfluences)
		.filter((v) => v !== undefined)
	const wheels = Object.keys(manifest.board.wheels).map(node)
	const sides = ['A', 'B'].map((suffix, i) => ({
		s: i * 2 - 1,
		shoe: node(`Sneaker${suffix}`),
		thigh: node(`Thigh${suffix}`),
		shin: node(`Shin${suffix}`),
		hem: node(`Hem${suffix}`),
		arm: node(`Sleeve${suffix}`),
		fore: node(`Cuff${suffix}`),
		hand: node(`Cuff${suffix}_d79981`),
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
		const { fall, recovery: r, back } = p
		const reject = p.bail === 'Kick-away' ? sin(PI * ramp(p.frame, p.release, 191)) : 0
		const standing = 0.966 + 0.294 * lift - 0.295 * crouch - 0.074 * miss
		const hip = back
			? standing * (1 - back.reach) + 0.294 * back.reach - 0.154 * back.impact
			: standing
		const z = back
			? -0.267 * back.reach - 0.04 * back.impact - 0.069 * crouch * (1 - back.reach)
			: miss * 0.51 - 0.069 * crouch
		const upright = 0.22 + 0.68 * crouch + 0.21 * lift + 0.16 * miss
		const lean = back
			? upright * (1 - back.reach) -
				0.79 * back.reach -
				0.33 * back.elbows -
				0.035 * back.compress +
				0.045 * back.settle
			: upright
		const twist = (0.34 - 0.42 * reject - 0.25 * fall) * roles.travel - 0.31 * p.scoop
		jacket.rotation.set(lean, twist, roles.travel * 0.046 * crouch, 'XYZ')
		jacket.position.set(x, hip, z)
		seat.position.copy(jacket.position)
		seat.rotation.set(-0.97 * fall, twist * 0.42 * (1 - fall), 0)
		// Gather the dropped crotch as the legs extend, then fully flatten the seat.
		const gather = back ? 0.25 * back.reach + 0.75 * back.impact : 0
		for (const weights of seated) {
			weights[0] = gather
			weights[1] = Math.min(1, crouch + lift) * (1 - fall)
		}

		if (r) {
			jacket.position.set(x, hip + (r.height - hip) * r.blend, z * (1 - r.blend) + 0.3 * r.blend)
			const pose = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -roles.travel * r.angle)
			pose.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), r.pitch))
			jacket.quaternion.slerp(pose, r.blend)
			jacket.rotateY(roles.travel * (0.25 - 0.37 * r.tuck) * r.blend)
			seat.position.copy(jacket.position)
			seat.quaternion.slerp(jacket.quaternion, r.blend)
			seat.rotateX(-0.52 * r.blend - 0.29 * r.tuck)
			seat.rotateZ(roles.travel * 0.48 * r.tuck)
		}
		for (const fold of folds)
			fold[0] = min(
				1,
				0.24 +
					0.73 * crouch +
					0.72 * lift +
					0.14 * miss +
					(r?.tuck ?? 0) +
					0.47 * (back?.impact ?? 0),
			)

		head.rotation.set(
			0.24 +
				0.27 * lift +
				0.15 * crouch -
				0.355 * fall -
				(back?.elbows ?? 0) * 0.48 +
				(back?.settle ?? 0) * 0.11,
			(0.94 - 0.46 * lift - 1.22 * reject - 0.76 * fall) * roles.travel,
			-0.07 * roles.travel,
			'YXZ',
		)
		// Pivot the skull at the cervical joint instead of orbiting its center
		// around the waist. The jaw follows the gaze while the nape stays seated.
		head.position.set(0, 0.593, 0.022).applyQuaternion(jacket.quaternion).add(jacket.position)
		head.position.add(new Vector3(0, 0.069, 0.021).applyQuaternion(head.quaternion))
		// Pivot the neck from the collar as the chin tucks toward the chest.
		neck.position.set(0, 0, 0)
		neck.quaternion.identity()
		neck.scale.y = 1
		if (r) {
			const tucked = new Vector3(
				-roles.travel * 0.115 * r.tuck,
				0.662 - 0.131 * r.tuck,
				0.05 + 0.136 * r.tuck,
			)
			head.position.copy(tucked.applyQuaternion(jacket.quaternion).add(jacket.position))
			head.position.y = max(0.157, head.position.y)
			const collar = new Vector3(0, 0.485, 0.029)
			const direction = head.position
				.clone()
				.sub(jacket.position)
				.applyQuaternion(jacket.quaternion.clone().invert())
				.sub(collar)
			neck.scale.y = direction.length() / 0.177
			neck.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize())
			neck.position.copy(collar).sub(collar.multiply(neck.scale).applyQuaternion(neck.quaternion))
			const gaze = jacket.quaternion
				.clone()
				.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.81 * r.tuck))
			head.quaternion.slerp(gaze, r.blend)
		}
		for (const { s, shoe, thigh, shin, hem, arm, fore, hand } of sides) {
			const sole = contact(p, s)
			shoe.position.copy(sole)
			const popping = s === roles.popSide
			const setup = popping ? 0 : p.kickSetup
			const ankleFlick = popping ? 0 : p.snap * p.profile.roll
			shoe.rotation.set(
				popping ? 0.14 * p.flick : -0.56 * ankleFlick,
				s *
					(popping
						? 0.08
						: 0.19 + 0.24 * (1 - ease(p.frame, 96, 134)) + 0.36 * p.snap + 0.32 * setup) +
					0.26 * p.scoop,
				placement(p, s).pitch + s * 0.16 * ankleFlick,
				'ZXY',
			)
			if (r)
				shoe.rotation.set(
					0.21 * r.tuck,
					roles.travel * r.turn * 0.28 + s * 0.19,
					-roles.travel * r.shoe,
					'ZXY',
				)
			const ankle = new Vector3(0, 0.064, -0.037).applyQuaternion(shoe.quaternion).add(sole)
			const joint = new Vector3(s * 0.105, 0, 0)
				.applyQuaternion(jacket.quaternion)
				.add(jacket.position)
			if (back) joint.y -= 0.014 * back.impact
			const axis = ankle.clone().sub(joint)
			const bend = Math.sqrt(max(0, 0.408 ** 2 - axis.lengthSq() / 4))
			axis.normalize()
			const pole = new Vector3(s * (0.4 + 0.11 * lift + 0.3 * setup) - 0.16 * roles.travel, 0, 0.88)
			if (r)
				pole.lerp(
					new Vector3(s * 0.36 * cos(r.shoe), -s * roles.travel * 0.36 * sin(r.shoe), 1),
					r.tuck,
				)
			pole.addScaledVector(axis, -pole.dot(axis)).normalize()
			const knee = joint.clone().lerp(ankle, 0.5).addScaledVector(pole, bend)
			if (r) knee.y = max(0.092, knee.y)
			segment(thigh, joint, knee, 0.4, true)
			segment(shin, knee, ankle, 0.4, true)
			hem.position.copy(ankle)
			hem.quaternion.copy(shoe.quaternion).multiply(bind)
			// The back of the cuff drapes toward the heel as the legs extend.
			if (back) hem.quaternion.slerp(shin.quaternion, 0.37 * back.reach)
			const shoulder = new Vector3(s * 0.175, 0.423 + s * roles.travel * 0.025 * lift, 0)
				.applyQuaternion(jacket.quaternion)
				.add(jacket.position)
			const reach =
				0.26 +
				1.22 * lift +
				0.38 * miss +
				0.63 * reject * s * roles.travel +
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
			if (back) {
				// The wrist stays fixed as the shoulder sinks toward the floor.
				const bend = back.elbows
				const palm = new Vector3(x + s * 0.36, 0.054, z * (1 - back.reach) - 0.465 * back.reach)
				wrist.lerp(palm, back.reach)
				wrist.y += 0.076 * sin(PI * ramp(p.frame, 161, crashFrames.hands))
				const elbowY = 0.284 - 0.207 * bend
				const reachZ = Math.sqrt(max(0, 0.277 ** 2 - (elbowY - palm.y) ** 2 - 0.065 ** 2))
				elbow.lerp(new Vector3(x + s * 0.295, elbowY, palm.z - reachZ), back.reach)
			}
			if (r) {
				const side = s * roles.travel
				const plant = r.plant * (side > 0 ? 1 : 0)
				const tucked = r.tuck * (1 - plant)
				const rise = ease(p.frame, 231, 263) * (1 - ease(p.frame, 276, 311))
				const reach = 0.11 + 0.16 * rise
				const armTarget = shoulder
					.clone()
					.add(new Vector3(s * (0.1 + 0.08 * rise), -0.28, 0.04 + 0.14 * rise))
				const handTarget = armTarget
					.clone()
					.add(new Vector3(-s * 0.05, -0.245 + 0.21 * rise, reach))
				armTarget.lerp(new Vector3(roles.travel * 1.39, 0.19, 0.33), plant)
				handTarget.lerp(new Vector3(roles.travel * 1.49, 0.111, 0.52), plant)
				armTarget.lerp(
					new Vector3(s * 0.08, -0.24, 0.18).applyQuaternion(jacket.quaternion).add(shoulder),
					tucked,
				)
				handTarget.lerp(
					new Vector3(-s * 0.18, -0.19, 0.29).applyQuaternion(jacket.quaternion).add(shoulder),
					tucked,
				)
				elbow.lerp(armTarget, r.blend)
				wrist.lerp(handTarget, r.blend)
				elbow.y = max(0.088, elbow.y)
				wrist.y = max(0.115, wrist.y)
			}
			segment(arm, shoulder, elbow, 0.3)
			segment(fore, elbow, wrist, 0.29)
			fore.rotateY(s * (0.34 + 0.58 * lift))
			hand.position.set(0, 0, 0)
			hand.quaternion.identity()
			if (back) {
				// Rotate the palm about its wrist, independent of the forearm.
				const flat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -s * 0.94)
				flat.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), s * (PI / 2 + 0.07)))
				hand.quaternion.slerp(fore.quaternion.clone().invert().multiply(flat), back.palms)
				const pivot = new Vector3(0, -0.29, 0)
				hand.position.copy(pivot).sub(pivot.applyQuaternion(hand.quaternion))
				hand.position.add(
					new Vector3(0, -(0.023 - 0.003 * back.elbows) * back.palms, 0)
						.applyQuaternion(fore.quaternion.clone().invert())
						.divide(fore.scale),
				)
			}
		}
	}
	return { root, apply }
}
