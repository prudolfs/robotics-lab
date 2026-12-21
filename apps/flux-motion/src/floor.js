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
