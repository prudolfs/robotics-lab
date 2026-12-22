import { color, mx_noise_float, positionWorld, reflectVector } from 'three/tsl'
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

// Soft bands from the ceiling tubes and floor reflected in brushed aluminium.
// The reflection direction changes with both the truck and the active camera.
export function truckMetal() {
	const metal = new T.MeshStandardNodeMaterial()
	metal.vertexColors = true
	metal.color.set(0xa4abb2)
	metal.metalness = 0.7
	metal.roughness = 0.32
	const vertical = reflectVector.y
	const ceiling = vertical.smoothstep(0.02, 0.84)
	const floor = vertical.negate().smoothstep(0.02, 0.74)
	const tube = reflectVector.z.abs().smoothstep(0.03, 0.24).oneMinus().mul(ceiling)
	metal.emissiveNode = color(0xb7c9dc)
		.mul(ceiling.mul(0.24))
		.add(color(0xdac6ad).mul(floor.mul(0.22)))
		.add(color(0xfff3d9).mul(tube))
	return metal
}
