import { Link } from '@tanstack/react-router'
import {
	Maximize,
	MessageSquare,
	Pause,
	Play,
	RotateCcw,
	Smartphone,
	StepBack,
	StepForward,
	Video,
} from 'lucide-react'
import { type ReactNode, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Garage } from './garage'
import { usePlayer, views } from './player'
import { Choices, SettingsPanel } from './settings'
import { endFrame, fps } from './simulation'

function Action({
	name,
	run,
	children,
	primary = false,
}: {
	name: string
	run: () => void
	children: ReactNode
	primary?: boolean
}) {
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Button
						size="icon-lg"
						variant={primary ? 'default' : 'ghost'}
						aria-label={name}
						onClick={run}
					/>
				}
			>
				{children}
			</TooltipTrigger>
			<TooltipContent>{name}</TooltipContent>
		</Tooltip>
	)
}
function Transport() {
	const { take, frame, playing, seek, speed, replay, toggle } = usePlayer()
	const end = endFrame(take.bail)
	return (
		<section className="transport" aria-label="Playback">
			<div className="flex items-center justify-between gap-2">
				<span className="hidden text-muted-foreground sm:inline">Simulation</span>
				<div className="flex flex-wrap gap-1">
					{take.events.map((event) => (
						<Button variant="ghost" size="xs" key={event.name} onClick={() => seek(event.frame)}>
							{event.name}
						</Button>
					))}
				</div>
			</div>
			<div className="rail">
				{take.events.map((event) => (
					<i key={event.name} style={{ left: `${(event.frame / end) * 100}%` }} />
				))}
				<input
					aria-label="Playhead"
					type="range"
					style={{ '--progress': `${(frame / end) * 100}%` } as React.CSSProperties}
					min={0}
					max={end}
					value={frame}
					onChange={(e) => seek(e.target.valueAsNumber)}
				/>
			</div>
			<div className="controls">
				<Action name="Replay" run={replay}>
					<RotateCcw />
				</Action>
				<Action name="Previous frame" run={() => seek(frame - 1)}>
					<StepBack />
				</Action>
				<Action primary name={playing ? 'Pause' : 'Play'} run={toggle}>
					{playing ? <Pause /> : <Play />}
				</Action>
				<Action name="Next frame" run={() => seek(frame + 1)}>
					<StepForward />
				</Action>
				<span className="timestamp">
					{(frame / fps).toFixed(3)} <span>/ {(end / fps).toFixed(3)} s</span>
				</span>
				<span className="ml-auto">
					<Choices
						name="Playback speed"
						value={`${speed}×`}
						options={['0.25×', '0.5×', '1×']}
						change={(v) => usePlayer.setState({ speed: parseFloat(v) })}
					/>
				</span>
			</div>
		</section>
	)
}
export function Workbench() {
	const { take, view, clean, playing, frame } = usePlayer()
	useEffect(() => {
		function key(e: KeyboardEvent) {
			if (e.key === 'Escape') {
				usePlayer.setState({ clean: false })
				return
			}
			if (
				e.altKey ||
				e.ctrlKey ||
				e.metaKey ||
				(e.target instanceof HTMLElement && e.target.closest('button,input,select,a'))
			)
				return
			const p = usePlayer.getState()
			if (e.code === 'Space') p.toggle()
			else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
				p.seek(p.frame + (e.key === 'ArrowRight' ? 1 : -1))
			else if (e.key === 'r') p.replay()
			else if (p.clean && (e.key === 'w' || e.key === 'p'))
				usePlayer.setState({ view: e.key === 'p' ? 'Phone' : 'Wide' })
			else return
			e.preventDefault()
		}
		function exitClean() {
			if (usePlayer.getState().clean) usePlayer.setState({ clean: false })
		}
		window.addEventListener('pointerdown', exitClean)
		window.addEventListener('keydown', key)
		return () => {
			window.removeEventListener('keydown', key)
			window.removeEventListener('pointerdown', exitClean)
		}
	}, [])
	const result = take.events.some(
		(e) => (e.name === 'Bail' || e.name === 'Land') && frame >= e.frame,
	)
		? take.result
		: playing
			? 'Playing'
			: 'Paused'
	return (
		<div className={clean ? 'shell clean' : 'shell'}>
			<header>
				<svg width="35" height="28" viewBox="0 0 36 28" aria-hidden="true">
					<path
						fill="currentColor"
						d="M0 22 12 4H35L31 10H16L8 22ZM13 22 19 13H29L25 19H22L20 22Z"
					/>
				</svg>
				<h1>Flux Motion</h1>
				<span className="brand-sub">Robotics Lab</span>
			</header>
			<main className="workspace">
				<div className="monitor">
					<div className="toolbar">
						<div className="flex items-center gap-2">
							<Video size={17} />
							Take {String(take.attempt).padStart(2, '0')}
							<span className="status" data-state={result}>
								{result}
							</span>
						</div>
						<div className="flex items-center gap-2">
							<Choices
								name="Camera"
								options={views}
								value={view}
								change={(view) => usePlayer.setState({ view })}
							/>
							<Action
								name="Clean view (Esc to exit)"
								run={() => {
									usePlayer.setState({ clean: true })
									document.activeElement instanceof HTMLElement && document.activeElement.blur()
								}}
							>
								<Maximize />
							</Action>
						</div>
					</div>
					<div className="stage">
						<div className="screen">
							<Garage />
							{!clean && view === 'Inset' && (
								<div className="inset">
									<span>
										<Smartphone size={12} />
										Phone
									</span>
								</div>
							)}
							{!clean && (
								<div className="camera-label">
									{view === 'Phone' ? 'Phone' : 'Wide'} · {take.settings.trick} ·{' '}
									{take.settings.stance} / {take.settings.setup}
									{result === 'Bailed' && ` · ${take.bail}`}
								</div>
							)}
						</div>
					</div>
					<Transport />
				</div>
				<SettingsPanel key={take.attempt}>
					<Link
						className="ml-auto flex items-center gap-1 text-primary text-sm"
						to="/coach"
						search={{ take: take.attempt, frame, replay: take }}
						onClick={() => usePlayer.getState().seek(frame)}
					>
						<MessageSquare size={15} />
						Ask coach
					</Link>
				</SettingsPanel>
			</main>
		</div>
	)
}
