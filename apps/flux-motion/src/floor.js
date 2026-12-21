import { color, mx_noise_float, positionWorld } from 'three/tsl'
import * as T from 'three/webgpu'
export function concrete() {
	const floor = new T.MeshStandardNodeMaterial()
	floor.colorNode = color(0x95897b).mul(
		mx_noise_float(positionWorld.mul(26))
			.mul(0.16)
			.add(mx_noise_float(positionWorld.mul(1.7)).mul(0.24))
			.add(1),
	)
	floor.roughness = 0.69
	return floor
}

export function weather(tint) {
	const paint = new T.MeshStandardNodeMaterial()
	const fine = mx_noise_float(positionWorld.mul(46))
	const worn = mx_noise_float(positionWorld.mul(4.5)).add(fine.mul(0.45))
	paint.colorNode = color(tint).mul(worn.mul(0.19).add(0.89))
	paint.roughness = 0.85
	return paint
}
