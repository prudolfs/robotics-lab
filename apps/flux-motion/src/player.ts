import { create } from 'zustand'
import { advance, defaults, endFrame, makeTake, type Settings, type Take } from './simulation'
export const views = ['Wide', 'Inset', 'Phone'] as const
type Player = {
	take: Take
	frame: number
	remainder: number
	playing: boolean
	speed: number
	view: (typeof views)[number]
	clean: boolean
	seek: (frame: number) => void
	replay: () => void
	toggle: () => void
	place: (placement: Partial<Pick<Settings, 'tripod' | 'lane'>>) => void
	start: (settings: Settings) => void
	tick: (delta: number) => void
}
export const usePlayer = create<Player>((set, get) => ({
	take: makeTake(defaults, 1),
	frame: 117,
	remainder: 0,
	playing: false,
	speed: 1,
	view: 'Inset',
	clean: false,
	seek: (frame) =>
		set({
			frame: Math.max(0, Math.min(endFrame(get().take.bail), Math.round(frame))),
			remainder: 0,
			playing: false,
		}),
	replay: () => set({ frame: 0, remainder: 0, playing: true }),
	toggle: () =>
		get().frame === endFrame(get().take.bail) ? get().replay() : set({ playing: !get().playing }),
	place: (patch) =>
		set(({ take }) => ({ take: { ...take, settings: { ...take.settings, ...patch } } })),
	start: (config) => {
		const { attempt, seed } = get().take
		set({ take: makeTake(config, attempt + 1, seed), frame: 0, remainder: 0, playing: true })
	},
	tick: (delta) => {
		const { frame, remainder, playing, speed, take } = get()
		if (playing) set(advance(frame, remainder, delta, speed, take.bail))
	},
}))
