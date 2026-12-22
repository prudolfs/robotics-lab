import { useGLTF } from '@react-three/drei/webgpu'
import { Canvas, useFrame, useThree } from '@react-three/fiber/webgpu'
import { Component, type ReactNode, useEffect, useMemo, useState } from 'react'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three/webgpu'
import manifest from '../../../assets/flux-motion/manifest.json'
import { concrete, truckMetal, weather } from './floor.js'
import { contact, sample, skater } from './motion'
import { usePlayer } from './player'
import { fps } from './simulation'

export const probe = new URLSearchParams(location.search).has('probe')
const state = {
	time: null as number | null,
	bail: false,
	dual: true,
	submission: [] as number[],
	frames: [] as number[],
	ready: false,
}
function contactShadows() {
	const data = new Uint8Array(64 * 64 * 4)
	for (let i = 0; i < 4096; i++) {
		const distance = (((i % 64) - 31.5) ** 2 + (Math.floor(i / 64) - 31.5) ** 2) / 1024
		data[i * 4 + 3] = 255 * Math.max(0, 1 - distance) ** 3
	}
	const map = new T.DataTexture(data, 64, 64)
	map.magFilter = T.LinearFilter
	map.needsUpdate = true
	const plane = new T.PlaneGeometry(1, 1)
	const group = new T.Group()
	const patches = [
		{ side: 0 },
		{ side: -1 },
		{ side: 1 },
		...Object.values(manifest.board.wheels).map(([x, y, z]) => ({
			side: 0,
			wheel: new T.Vector3(x, y, z),
		})),
	]
	const crashPads = [-1, 0, 1].map((side) => {
		const pad = new T.Mesh(
			plane,
			new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
		)
		pad.rotation.x = -Math.PI / 2
		pad.scale.set(side ? 0.27 : 0.64, side ? 0.61 : 0.47, 1)
		group.add(pad)
		return { pad, side }
	})
	const meshes = patches.map((patch) => {
		const { side } = patch
		const wheel = 'wheel' in patch ? patch.wheel : null
		const mesh = new T.Mesh(
			plane,
			new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
		)
		mesh.rotation.x = -Math.PI / 2
		mesh.scale.set(side ? 0.35 : 1.55, side ? 0.55 : 0.62, 1)
		group.add(mesh)
		if (wheel) mesh.scale.set(0.16, 0.105, 1)
		return { mesh, side, wheel }
	})
	return {
		group,
		apply(p: ReturnType<typeof sample>) {
			for (const { pad, side } of crashPads) {
				pad.visible = !!p.back
				if (!p.back) continue
				const { impact, elbows, reach } = p.back
				pad.position.set(
					p.x + side * 0.33,
					0.007,
					p.lane - p.roles.face * (side ? 0.46 + 0.12 * elbows : 0.31),
				)
				pad.material.opacity = side ? reach ** 6 * (0.18 + 0.48 * elbows) : 0.78 * impact
			}
			const rotation = new T.Euler(p.roll, p.yaw, p.pitch, 'YZX')
			for (const { mesh, side, wheel } of meshes) {
				if (wheel) {
					mesh.position.copy(wheel).applyEuler(rotation)
					const gap = p.height + mesh.position.y - manifest.board.wheelRadius
					mesh.position.set(p.deckX + mesh.position.x, 0.006, p.lane + mesh.position.z)
					mesh.material.opacity = 0.85 * Math.exp(-52 * Math.max(0, gap))
					continue
				}
				const point = side ? contact(p, side) : new T.Vector3(p.deckX, p.height - 0.09, 0)
				mesh.position.set(point.x, 0.007, p.lane + p.roles.face * point.z)
				mesh.material.opacity = 0.58 * Math.exp(-10 * point.y)
			}
		},
		dispose() {
			map.dispose()
			plane.dispose()
			for (const { pad } of crashPads) pad.material.dispose()
			for (const { mesh } of meshes) mesh.material.dispose()
		},
	}
}
function Stage({ ready }: { ready: () => void }) {
	const shadows = useMemo(contactShadows, [])
	const renderer = useThree((s) => s.renderer) as T.WebGPURenderer
	const { scene: source, cameras } = useGLTF('/garage.glb')
	const { scene: rider } = useGLTF('/skater.glb')
	const garage = useMemo(() => source.clone(), [source])
	const [wide, lens] = ['Wide', 'Lens'].map(
		(name) => cameras.find((c) => c.name === name) as T.PerspectiveCamera,
	)
	const { actor, target, key, quad, rig, screen, metal } = useMemo(() => {
		const slab = garage.getObjectByName('Floor') as T.Mesh
		slab.material = concrete()
		slab.receiveShadow = true
		for (const name of ['Bands', 'Beams', 'Piers', 'Slab', 'Bays', 'Base']) {
			const m = garage.getObjectByName(name) as T.Mesh
			m.material = weather((m.material as T.MeshStandardMaterial).color)
		}
		garage.traverse((obj) => {
			if (obj.name.startsWith('Tripod') || obj.name === 'Piers' || obj.name === 'Gate')
				obj.castShadow = true
			if (obj.name === 'Services_fff1cd')
				(obj as T.Mesh).material = new T.MeshBasicMaterial({ color: 0xfff3ce })
		})
		const tube = garage.getObjectByName('Tube') as T.Mesh
		tube.material = new T.MeshBasicMaterial({ color: 0xfff6da })
		const actor = skater(rider)
		const metal = truckMetal()
		actor.root.traverse((m) => {
			m.castShadow = true
			m.receiveShadow = true
			if (m instanceof T.Mesh && /^(Board|Roller)/.test(m.name) && m.material.metalness > 0)
				m.material = metal
		})
		const key = new T.DirectionalLight(0xffeed9, 1.03)
		key.position.set(-2, 6, 2)
		key.castShadow = true
		key.shadow.mapSize.set(2048, 2048)
		key.shadow.radius = 3
		key.shadow.normalBias = 0.009
		const target = new T.RenderTarget(960, 540, { samples: 4 })
		target.texture.colorSpace = T.SRGBColorSpace
		const quad = new T.QuadMesh(
			new T.MeshBasicMaterial({ map: target.texture, depthTest: false, depthWrite: false }),
		)
		// The exported stand includes geometry baked at the original lens position.
		// Rotate every part together about the middle of the selected lane.
		const rig = new T.Group()
		const parts = new Map<T.Material, T.BufferGeometry[]>()
		garage.updateMatrixWorld(true)
		const mount = garage.getObjectByName('TripodMount')
		const display = mount?.getObjectByName('Viewfinder')
		if (!mount || !(display instanceof T.Mesh)) throw new Error('Missing tripod or phone display')
		const screen = new T.Mesh(
			display.geometry.clone().applyMatrix4(display.matrixWorld),
			new T.MeshBasicMaterial({ map: target.texture }),
		)
		rig.add(screen)
		mount.traverse((part) => {
			if (!(part instanceof T.Mesh) || part === display) return
			const geometry = part.geometry.clone().deleteAttribute('uv').applyMatrix4(part.matrixWorld)
			const list = parts.get(part.material) ?? []
			list.push(geometry)
			parts.set(part.material, list)
		})
		garage.remove(mount)
		for (const [material, geometries] of parts) {
			const part = new T.Mesh(mergeGeometries(geometries), material)
			part.castShadow = true
			rig.add(part)
		}
		garage.add(rig)
		return { actor, key, target, quad, rig, screen, metal }
	}, [garage, rider])
	useEffect(() => {
		ready()
		return () => {
			metal.dispose()
			screen.material.dispose()
			for (const part of rig.children) if (part instanceof T.Mesh) part.geometry.dispose()
			shadows.dispose()
			target.dispose()
			;(quad.material as T.Material).dispose()
		}
	}, [ready, target, quad, shadows, metal, rig, screen])
	useFrame(
		({ scene, size }, delta) => {
			const elapsed = performance.now() / 1000
			const time = state.time ?? elapsed % 2
			if (!probe) usePlayer.getState().tick(delta)
			const { take, frame, view, clean } = usePlayer.getState()
			const config = take.settings
			const pose = probe
				? sample(
						time,
						(state.time === null ? elapsed % 4 >= 2 : state.bail) ? 'Under-rotation' : null,
					)
				: sample(frame / fps, take.bail, config)
			const angle = T.MathUtils.degToRad(config.tripod % 360)
			rig.rotation.y = angle
			rig.position.z = pose.lane
			const radius = manifest.cameras.Lens.orbitRadius
			const along = Math.sin(angle)
			lens.position.set(
				radius * along,
				manifest.cameras.Lens.position[1],
				pose.lane + radius * Math.cos(angle),
			)
			lens.lookAt(0, 0.94, pose.lane)
			// Widen the lens when the run points toward the tripod.
			const zoom = (1 - 0.49 * along ** 2) * (pose.bail === 'Shoulder flip' ? 0.73 : 1)
			if (lens.zoom !== zoom) {
				lens.zoom = zoom
				lens.updateProjectionMatrix()
			}
			const inset = !probe && view === 'Inset' && !clean
			const canvas = renderer.domElement as HTMLCanvasElement
			actor.apply(pose)
			shadows.apply(pose)
			const before = performance.now()
			// Reuse the inset feed on the device. Never sample the target while writing it.
			const facingWide =
				along * wide.position.x + Math.cos(angle) * (wide.position.z - pose.lane) > radius
			const showScreen = facingWide && (probe ? state.dual : view !== 'Phone')
			screen.visible = false
			if (probe ? state.dual : inset || showScreen) {
				renderer.setRenderTarget(target)
				renderer.render(scene, lens)
				renderer.setRenderTarget(null)
			}
			screen.visible = showScreen
			renderer.render(scene, !probe && view === 'Phone' ? lens : wide)
			if (inset) {
				const w = size.width * 0.305,
					h = (w * 9) / 16
				renderer.autoClear = false
				renderer.setViewport(size.width - w - 12, 12, w, h)
				quad.render(renderer)
				renderer.setViewport(0, 0, size.width, size.height)
				renderer.autoClear = true
			}
			if (!probe) {
				canvas.dataset.tripod = String(config.tripod)
				canvas.dataset.lane = config.lane
				canvas.dataset.wide = view === 'Phone' ? '' : String(frame)
				canvas.dataset.phone = inset || view === 'Phone' ? String(frame) : ''
				return
			}
			if (state.submission.length < 1000) state.submission.push(performance.now() - before)
			if (!state.ready) {
				state.ready = true
				Object.assign(window, {
					probe: state,
					phone: async () => {
						const pixels = await renderer.readRenderTargetPixelsAsync(
							target,
							0,
							0,
							target.width,
							target.height,
						)
						const canvas = document.createElement('canvas')
						canvas.width = target.width
						canvas.height = target.height
						canvas
							.getContext('2d')
							?.putImageData(
								new ImageData(
									new Uint8ClampedArray(pixels.buffer as ArrayBuffer),
									target.width,
									target.height,
								),
								0,
								0,
							)
						return canvas.toDataURL()
					},
				})
			}
			if (state.frames.length < 1000) state.frames.push(delta * 1000)
		},
		{ phase: 'render' },
	)
	return (
		<>
			<primitive object={garage} />
			<primitive object={shadows.group} />
			<primitive object={actor.root} />
			<primitive object={key} />
			<hemisphereLight args={[0xe0edff, 0xb9c7e4, 0.84]} />
			{[-6, -3, 0, 3, 6].map((x) => (
				<pointLight key={x} position={[x, 2.95, -1]} args={[0xffe6c6, 10, 5]} />
			))}
			<directionalLight position={[2, 4, -4]} color={0xbcdcff} intensity={0.75} />
			<pointLight position={[0, 2.1, -6]} args={[0x9adfff, 24, 7]} />
			<pointLight position={[0.5, 1.75, 2.1]} args={[0xffe5c4, 6, 3.6]} />
			<fog attach="fog" args={[0x1e2836, 4, 18]} />
		</>
	)
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
	state = { failed: false }
	static getDerivedStateFromError() {
		return { failed: true }
	}
	render() {
		return this.state.failed ? <output>WebGPU scene failed to load.</output> : this.props.children
	}
}
async function initialize({ canvas }: { canvas: HTMLCanvasElement }) {
	const gl = new T.WebGPURenderer({ canvas, antialias: true })
	await gl.init()
	if (!(gl.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend) {
		gl.dispose()
		throw Error('WebGPU backend unavailable')
	}
	return gl
}
export function Garage() {
	const [available, setAvailable] = useState<boolean>()
	const [loaded, setLoaded] = useState(false)
	const ready = useMemo(() => () => setLoaded(true), [])
	useEffect(() => {
		if (!navigator.gpu) {
			setAvailable(false)
			return
		}
		navigator.gpu
			.requestAdapter()
			.then((a) => setAvailable(!!a))
			.catch(() => setAvailable(false))
	}, [])
	if (available === false)
		return <output>WebGPU unavailable. A compatible GPU and browser are required.</output>
	return (
		<Boundary>
			{!loaded && <output>Loading garage…</output>}
			{available && (
				<Canvas
					style={{ position: 'absolute', inset: 0 }}
					shadows
					dpr={probe ? 1 : [1, 2]}
					renderer={initialize}
				>
					<Stage ready={ready} />
				</Canvas>
			)}
		</Boundary>
	)
}
