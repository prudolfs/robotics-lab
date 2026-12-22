import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Mesh, Texture, Vector3 } from 'three/webgpu'
import { expect, it } from 'vitest'
import { sample, skater } from './motion'
import { crashFrames, defaults, fps, settings } from './simulation'

it('plants the hands, seat and elbows in order on the exported rider', async () => {
	// Read geometry without an image decoder in the Node test environment.
	const loader = new GLTFLoader().register(() => ({
		name: 'geometry-only',
		loadTexture: async () => new Texture(),
	}))
	const bytes = await readFile(new URL('../public/skater.glb', import.meta.url))
	const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
	const rider = skater(scene)
	// Include the pocket trim, label and waist tape in the floor checks.
	const seatDetails = rider.root.getObjectByName('Seat')?.children.map((child) => child.name) ?? []
	expect(seatDetails).toContain('Seat_555443')
	const vertex = new Vector3()
	function floorContact(name: string) {
		const mesh = rider.root.getObjectByName(name)
		if (!(mesh instanceof Mesh)) throw new Error(`Missing ${name}`)
		let gap = Infinity
		let left = Infinity,
			right = -Infinity
		let rear = Infinity,
			front = -Infinity
		for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
			mesh.getVertexPosition(i, vertex)
			vertex.applyMatrix4(mesh.matrixWorld)
			gap = Math.min(gap, vertex.y)
			if (vertex.y < 0.004) {
				left = Math.min(left, vertex.x)
				right = Math.max(right, vertex.x)
				rear = Math.min(rear, vertex.z)
				front = Math.max(front, vertex.z)
			}
		}
		return { gap, width: right - left, depth: front - rear }
	}
	for (const stance of settings.shape.stance.options) {
		for (const setup of settings.shape.setup.options) {
			for (const frame of [...Object.values(crashFrames), 240]) {
				rider.apply(sample(frame / fps, 'Crash', { ...defaults, stance, setup }))
				rider.root.updateMatrixWorld(true)
				// A pocket touching at a single point can hide a floating seat.
				const seat = floorContact('Seat_61604d')
				expect(seat.gap).toBeGreaterThan(-0.001)
				if (frame >= crashFrames.seat) {
					expect(seat.width).toBeGreaterThan(0.16)
					expect(seat.depth).toBeGreaterThan(0.09)
				} else expect(seat.gap).toBeGreaterThan(0.08)
				for (const name of [...seatDetails, 'Jacket_604239', 'Jacket_352f30']) {
					expect(floorContact(name).gap).toBeGreaterThan(-0.001)
				}
				for (const side of ['A', 'B']) {
					const hand = floorContact(`Cuff${side}_d79981`).gap
					const elbow = floorContact(`Cuff${side}_604239`).gap
					expect(Math.abs(hand)).toBeLessThan(0.005)
					expect(elbow).toBeGreaterThan(-0.001)
					expect(elbow < 0.004).toBe(frame >= crashFrames.elbows)
				}
			}
		}
	}
})
