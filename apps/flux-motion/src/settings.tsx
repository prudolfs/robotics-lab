import { Slider } from '@base-ui/react/slider'
import { useForm } from '@tanstack/react-form'
import { Camera, Orbit, Plus, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { usePlayer } from './player'
import { resolve, type Settings, settings } from './simulation'
import { description, tricks } from './tricks'

export function Choices<T extends string>({
	name,
	options,
	value,
	change,
}: {
	name: string
	options: readonly T[]
	value: T
	change: (v: T) => void
}) {
	return (
		<ToggleGroup
			aria-label={name}
			spacing={1}
			size="sm"
			className="choices"
			value={[value]}
			onValueChange={(values) => {
				const selected = options.find((o) => o === values[0])
				if (selected) change(selected)
			}}
		>
			{options.map((o) => (
				<ToggleGroupItem key={o} value={o}>
					{o}
				</ToggleGroupItem>
			))}
		</ToggleGroup>
	)
}
export function Diagram({ config }: { config: Settings }) {
	const roles = resolve(config)
	const caption = `${roles.lead} foot leads · ${roles.popFoot} pops ${roles.pop.toLowerCase()} · ${roles.flickFoot} ${config.trick === 'Ollie' ? 'slides' : config.trick === 'Pop shove-it' ? 'guides' : 'flicks'}`
	return (
		<figure className="diagram">
			<svg role="img" aria-label={caption} viewBox="0 0 280 100">
				<title>{caption}</title>
				<path
					d="M56 35H214Q251 35 251 55T214 75H56Q30 75 30 55T56 35Z"
					fill="#192331"
					stroke="#93a5b9"
					strokeWidth="1.5"
				/>
				<path d="M79 36V74M201 36V74" stroke="#65758a" strokeDasharray="3 3" />
				{[81, 193].map((x) => (
					<g key={x} fill="#90a0b7">
						{[45, 65].map((y) => (
							<g key={y}>
								<circle cx={x} cy={y} r="2" />
								<circle cx={x + 7} cy={y} r="2" />
							</g>
						))}
					</g>
				))}
				<g
					transform={roles.travel === 1 ? '' : 'translate(280 0) scale(-1 1)'}
					stroke="currentColor"
					fill="none"
					strokeWidth="2"
					strokeLinecap="round"
				>
					<path d="M117 13H163L157 7M163 13L157 19" />
				</g>
				<path
					d={roles.popSide === 1 ? 'M230 36Q250 39 250 55T230 74' : 'M49 36Q31 38 31 55T49 74'}
					fill="none"
					stroke="var(--primary)"
					strokeWidth="5"
				/>
				{[-1, 1].map((side) => {
					const foot = side === 1 ? roles.front : roles.back
					const pop = side === roles.popSide
					return (
						<g key={foot} transform={`translate(${140 + side * (pop ? 89 : 43)} 56)`}>
							<g transform={`scale(${foot === 'Left' ? 1 : -1} ${roles.face}) rotate(-10)`}>
								<path
									d="M-11 -20Q-11 -30 0 -30T11 -19L10 -3Q9 4 14 14Q17 29 3 31Q-12 33 -14 22L-13 7Z"
									stroke="#101822"
									strokeWidth="2"
									fill={pop ? 'var(--primary)' : '#e9f1fb'}
								/>
								<path d="M-7 12H8M-7 17H8M-6 22H7" stroke="#4b5565" strokeWidth="1.5" />
							</g>
							<text
								textAnchor="middle"
								y={roles.face === 1 ? -3 : 12}
								fill="#152332"
								fontWeight="700"
								fontSize="13"
							>
								{foot[0]}
							</text>
						</g>
					)
				})}
			</svg>
			<figcaption>{caption}</figcaption>
		</figure>
	)
}
function LiveFraming() {
	const { lane, tripod } = usePlayer((s) => s.take.settings)
	const place = usePlayer((s) => s.place)
	return (
		<section aria-label="Live framing" className="framing">
			<FieldSet className="gap-1">
				<FieldLegend variant="label">Lane</FieldLegend>
				<Choices
					name="Lane"
					options={settings.shape.lane.options}
					value={lane}
					change={(lane) => place({ lane })}
				/>
			</FieldSet>
			<Field className="gap-0">
				<Slider.Root
					min={0}
					max={360}
					step={1}
					value={tripod}
					onValueChange={(tripod) => place({ tripod })}
				>
					<div className="flex items-center justify-between font-medium">
						<Slider.Label className="flex items-center gap-2">
							<Camera size={15} />
							Tripod angle
						</Slider.Label>
						<Slider.Value className="text-primary tabular-nums">{(_, v) => `${v}°`}</Slider.Value>
					</div>
					<Slider.Control className="flex h-6 cursor-pointer touch-none items-center">
						<Slider.Track className="h-1.5 w-full rounded-full bg-input">
							<Slider.Indicator className="rounded-full bg-primary" />
							<Slider.Thumb className="size-4 rounded-full border-2 border-foreground bg-primary ring-ring/30 focus-visible:ring-4" />
						</Slider.Track>
					</Slider.Control>
				</Slider.Root>
				<div className="flex justify-between text-muted-foreground">
					{[0, 90, 180, 270, 360].map((angle) => (
						<Button key={angle} variant="ghost" size="xs" onClick={() => place({ tripod: angle })}>
							{angle}°
						</Button>
					))}
				</div>
			</Field>
		</section>
	)
}

export function SettingsPanel({ children }: { children: React.ReactNode }) {
	const take = usePlayer((s) => s.take)
	const form = useForm({
		defaultValues: take.settings,
		validators: { onSubmit: settings },
		onSubmit: ({ value }) =>
			usePlayer
				.getState()
				.start({ ...value, lane: take.settings.lane, tripod: take.settings.tripod }),
	})
	return (
		<aside>
			<h2>
				<SlidersHorizontal size={17} />
				Next take {children}
			</h2>
			<form
				onSubmit={(e) => {
					e.preventDefault()
					void form.handleSubmit()
				}}
			>
				<FieldGroup className="gap-4">
					<form.Field name="trick">
						{(field) => (
							<Field>
								<FieldLabel htmlFor="trick">Trick</FieldLabel>
								<Select
									items={tricks.map((value) => ({ value, label: value }))}
									value={field.state.value}
									onValueChange={(v) => {
										if (v) field.handleChange(v)
									}}
								>
									<SelectTrigger id="trick">
										<Orbit className="text-primary" />
										<SelectValue />
									</SelectTrigger>
									<SelectContent alignItemWithTrigger={false}>
										{[tricks.slice(0, 4), tricks.slice(4)].map((group, i) => (
											<SelectGroup key={group[0]}>
												<SelectLabel>{i ? 'Combinations' : 'Fundamentals'}</SelectLabel>
												{group.map((t) => (
													<SelectItem key={t} value={t}>
														{t}
														<span
															aria-hidden="true"
															className="ml-auto text-muted-foreground text-xs"
														>
															{description(t)}
														</span>
													</SelectItem>
												))}
											</SelectGroup>
										))}
									</SelectContent>
								</Select>
							</Field>
						)}
					</form.Field>
					{(['stance', 'setup'] as const).map((key) => (
						<form.Field key={key} name={key}>
							{(field) => {
								const name = key === 'stance' ? 'Stance' : 'Setup'
								return (
									<FieldSet className="gap-1">
										<FieldLegend variant="label">{name}</FieldLegend>
										<Choices
											name={name}
											options={settings.shape[key].options}
											value={field.state.value}
											change={field.handleChange}
										/>
									</FieldSet>
								)
							}}
						</form.Field>
					))}
					<form.Subscribe selector={(s) => s.values}>
						{(config) => <Diagram config={config} />}
					</form.Subscribe>
					<form.Field name="chance">
						{(field) => (
							<Field>
								<Slider.Root
									min={0}
									max={100}
									step={1}
									value={field.state.value}
									onValueChange={field.handleChange}
								>
									<div className="flex items-center justify-between font-medium">
										<Slider.Label>Success chance</Slider.Label>
										<Slider.Value className="text-primary tabular-nums">
											{(_, value) => `${value}%`}
										</Slider.Value>
									</div>
									<Slider.Control className="mt-1 flex h-6 cursor-pointer touch-none items-center">
										<Slider.Track className="h-1.5 w-full rounded-full bg-input">
											<Slider.Indicator className="rounded-full bg-primary" />
											<Slider.Thumb className="size-4 rounded-full border-2 border-foreground bg-primary ring-ring/30 focus-visible:ring-4" />
										</Slider.Track>
									</Slider.Control>
								</Slider.Root>
							</Field>
						)}
					</form.Field>
					<Button type="submit" size="lg">
						<Plus data-icon="inline-start" />
						New take
					</Button>
				</FieldGroup>
			</form>
			<LiveFraming />
		</aside>
	)
}
