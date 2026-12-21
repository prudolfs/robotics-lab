import { useGLTF } from '@react-three/drei/webgpu'
import { Canvas, useFrame, useThree } from '@react-three/fiber/webgpu'
import { useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import * as T from 'three/webgpu'
import { concrete } from './floor.js'
import { proxy, sample } from './motion'

const status = document.querySelector('output') as HTMLOutputElement
const state = {
	time: null as number | null,
	bail: false,
	dual: true,
	submission: [] as number[],
	frames: [] as number[],
	ready: false,
}
function Stage() {
	const renderer = useThree((s) => s.renderer) as T.WebGPURenderer
	const { scene: garage, cameras } = useGLTF('/garage.glb')
	const [wide, lens] = ['Wide', 'Lens'].map(
		(name) => cameras.find((c) => c.name === name) as T.Camera,
	)
	const { actor, target, key } = useMemo(() => {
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
		return { actor, key, target }
	}, [garage])
	useFrame(
		({ scene }, delta) => {
			const elapsed = performance.now() / 1000
			const time = state.time ?? elapsed % 2
			const pose = sample(time, state.time === null ? elapsed % 4 >= 2 : state.bail)
			actor.apply(pose)
			const before = performance.now()
			if (state.dual) {
				renderer.setRenderTarget(target)
				renderer.render(scene, lens)
				renderer.setRenderTarget(null)
			}
			renderer.render(scene, wide)
			if (state.submission.length < 1000) state.submission.push(performance.now() - before)
			if (!state.ready) {
				status.hidden = true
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
async function start() {
	if (!navigator.gpu || !(await navigator.gpu.requestAdapter())) {
		status.value = 'WebGPU unavailable. A compatible GPU and browser are required.'
		return
	}
	createRoot(document.querySelector('main') as HTMLElement).render(
		<Canvas
			shadows
			dpr={1}
			renderer={async ({ canvas }: { canvas: HTMLCanvasElement }) => {
				const gl = new T.WebGPURenderer({ canvas, antialias: true })
				try {
					await gl.init()
				} catch (error) {
					status.value = 'WebGPU initialization failed.'
					throw error
				}
				if (!(gl.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend) {
					status.value = 'WebGPU backend unavailable.'
					throw Error(status.value)
				}
				return gl
			}}
		>
			<Stage />
		</Canvas>,
	)
}
start().catch((e) => {
	status.value = String(e)
})
