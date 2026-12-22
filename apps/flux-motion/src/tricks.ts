// Canonical stance faces +Z. Positive roll is a heel flip, negative yaw a backside scoop.
export const tricks = [
	'Ollie',
	'Kickflip',
	'Heelflip',
	'Pop shove-it',
	'Varial kickflip',
	'Varial heelflip',
	'Hardflip',
	'Inward heelflip',
	'360 flip',
] as const
export type Trick = (typeof tricks)[number]
function profile(roll: number, spin: number, tilt: number, start: number, catchFrame: number) {
	return { roll, spin, tilt, start, catchFrame }
}
export const profiles: Record<Trick, ReturnType<typeof profile>> = {
	Ollie: profile(0, 0, 0, 96, 125),
	Kickflip: profile(-1, 0, 0, 96, 139),
	Heelflip: profile(1, 0, 0, 95, 141),
	'Pop shove-it': profile(0, -0.5, 0, 88, 133),
	'Varial kickflip': profile(-1, -0.5, 0.09, 92, 141),
	'Varial heelflip': profile(1, 0.5, 0.13, 92, 142),
	Hardflip: profile(-1, 0.5, 0.76, 90, 144),
	'Inward heelflip': profile(1, -0.5, 0.48, 91, 144),
	'360 flip': profile(-1, -1, 0.21, 89, 145),
}
export function description(trick: Trick) {
	if (trick === 'Ollie') return 'Straight pop'
	const p = profiles[trick]
	const scoop = p.spin ? `${(p.spin < 0 ? 'BS ' : 'FS ') + Math.abs(360 * p.spin)}°` : ''
	return [scoop, p.roll === 1 ? 'Heel' : p.roll === -1 ? 'Kick' : 'Scoop']
		.filter(Boolean)
		.join(' · ')
}
