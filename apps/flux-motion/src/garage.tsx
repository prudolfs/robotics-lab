import { useGLTF } from '@react-three/drei/webgpu'
import { Canvas, useFrame, useThree } from '@react-three/fiber/webgpu'
import { Component, type ReactNode, useEffect, useMemo, useState } from 'react'
import * as T from 'three/webgpu'
import { concrete } from './floor.js'
import { proxy, sample } from './motion'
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
function Stage({ ready }: { ready: () => void }) {
	const renderer = useThree((s) => s.renderer) as T.WebGPURenderer
	const { scene: source, cameras } = useGLTF('/garage.glb')
	const garage = useMemo(() => source.clone(), [source])
	const [wide, lens] = ['Wide', 'Lens'].map(
		(name) => cameras.find((c) => c.name === name) as T.Camera,
	)
	const { actor, target, key, quad, rig } = useMemo(() => {
		const slab = garage.getObjectByName('Floor') as T.Mesh
		slab.material = concrete()
		slab.receiveShadow = true
		const tube = garage.getObjectByName('Tube') as T.Mesh
		tube.material = new T.MeshBasicMaterial({ color: 0xfff6da })
		const actor = proxy()
		actor.root.traverse((m) => {
			m.castShadow = true
		})
		const key = new T.DirectionalLight(0xffefd7, 1.45)
		key.position.set(-1, 6, 2)
		key.castShadow = true
		key.shadow.mapSize.set(1024, 1024)
		key.shadow.normalBias = 0.009
		const target = new T.RenderTarget(960, 540, { samples: 4 })
		target.texture.colorSpace = T.SRGBColorSpace
		const quad = new T.QuadMesh(
			new T.MeshBasicMaterial({ map: target.texture, depthTest: false, depthWrite: false }),
		)
		const rig = garage.children
			.filter((o) => /^(Tripod|Phone|Post)/.test(o.name))
			.map((o) => ({ o, base: o.position.clone() }))
		return { actor, key, target, quad, rig }
	}, [garage])
	useEffect(() => {
		ready()
		return () => {
			target.dispose()
			;(quad.material as T.Material).dispose()
		}
	}, [ready, target, quad])
	useFrame(
		({ scene, size }, delta) => {
			const elapsed = performance.now() / 1000
			const time = state.time ?? elapsed % 2
			if (!probe) usePlayer.getState().tick(delta)
			const { take, frame, view, clean } = usePlayer.getState()
			const config = take.settings
			const pose = probe
				? sample(time, state.time === null ? elapsed % 4 >= 2 : state.bail)
				: sample(frame / fps, take.result === 'Bailed', config)
			const diagonal = !probe && config.tripod === 'Diagonal'
			const shift = diagonal ? 1.12 : 0
			for (const { o, base } of rig) o.position.set(base.x + shift, base.y, base.z)
			lens.position.x = shift
			lens.lookAt(0, 0.94, pose.lane)
			const inset = !probe && view === 'Inset' && !clean
			const canvas = renderer.domElement as HTMLCanvasElement
			actor.apply(pose)
			const before = performance.now()
			if (probe ? state.dual : inset) {
				renderer.setRenderTarget(target)
				renderer.render(scene, lens)
				renderer.setRenderTarget(null)
			}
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
			<primitive object={actor.root} />
			<primitive object={key} />
			<hemisphereLight args={[0xfff8ef, 0xb7caff, 0.72]} />
			{[-6, -3, 0, 3, 6].map((x) => (
				<pointLight key={x} position={[x, 2.95, -1]} args={[0xffe6bc, 12, 5]} />
			))}
			<fog attach="fog" args={[0x24232a, 4, 19]} />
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
