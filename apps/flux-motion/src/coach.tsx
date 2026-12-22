import { useForm } from '@tanstack/react-form'
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import {
	ArrowLeft,
	ArrowUp,
	Clapperboard,
	History,
	MessagesSquare,
	Plus,
	Square,
	X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { type Chat, type Client, reply } from './contracts'
import { lesson } from './lesson'
import { usePlayer } from './player'
import { fps, type Take } from './simulation'

const key = ['coach', 'history']
function useHistory() {
	const cache = useQueryClient()
	const { data: chats = [] } = useQuery<Chat[]>({ queryKey: key, queryFn: skipToken })
	const socket = useRef<WebSocket | null>(null)
	const [online, setOnline] = useState(false)
	const [error, setError] = useState('')
	useEffect(() => {
		let closed = false
		let retry: number
		function connect() {
			const ws = new WebSocket('/coach-ws')
			socket.current = ws
			ws.onopen = () => ws.send(JSON.stringify({ type: 'history' }))
			ws.onmessage = (e) => {
				const result = reply.safeParse(JSON.parse(e.data))
				if (!result.success) return
				const event = result.data
				if (event.type === 'history') {
					cache.setQueryData(key, event.chats)
					setOnline(true)
				}
				if (event.type === 'error') setError(event.message)
				if (event.type === 'delta')
					cache.setQueryData<Chat[]>(key, (old) =>
						old?.map((item) =>
							item.id !== event.chat
								? item
								: {
										...item,
										turns: item.turns.map((turn) =>
											turn.id === event.id ? { ...turn, answer: turn.answer + event.text } : turn,
										),
									},
						),
					)
			}
			ws.onclose = () => {
				if (!closed) {
					setOnline(false)
					retry = window.setTimeout(connect, 2500)
				}
			}
		}
		connect()
		return () => {
			closed = true
			clearTimeout(retry)
			socket.current?.close()
		}
	}, [cache])
	function send(msg: Client) {
		if (socket.current?.readyState !== WebSocket.OPEN) return false
		setError('')
		socket.current.send(JSON.stringify(msg))
		return true
	}
	return { online, chats, send, error }
}
function linkedAnswer(text: string, takes: Take[]) {
	if (takes.length !== 1) return text
	const take = takes[0]
	let offset = 0
	return text.split(/(\b\d+\.\d{3}\s?s\b)/).map((part, i) => {
		offset += part.length
		if (i % 2 === 0) return part
		const event = take.events.find((e) => (e.frame / fps).toFixed(3) === part.replace(/\s?s$/, ''))
		if (!event) return part
		return (
			<Link
				key={offset}
				className="text-primary underline underline-offset-2"
				to="/"
				search={{ replay: take, take: take.attempt, frame: event.frame }}
			>
				{part}
			</Link>
		)
	})
}
function Timeline({ take }: { take: Take }) {
	return (
		<section className="rounded-xl border border-border p-3">
			<div className="flex items-center gap-2 text-sm">
				<Clapperboard size={16} />
				Take {take.attempt} · {take.settings.setup} {take.settings.trick}
				<span className="ml-auto text-muted-foreground text-xs">Simulation</span>
			</div>
			<div className="mt-2 flex flex-wrap gap-2">
				{take.events.map((event) => (
					<Button
						variant="secondary"
						size="xs"
						key={event.name}
						nativeButton={false}
						render={
							<Link to="/" search={{ replay: take, take: take.attempt, frame: event.frame }} />
						}
					>
						{event.name} · {(event.frame / fps).toFixed(3)}s
					</Button>
				))}
			</div>
			<details className="mt-3 text-muted-foreground text-sm">
				<summary className="cursor-pointer">Review simulation notes</summary>
				<p className="pt-2 leading-6">{lesson(take)}</p>
			</details>
		</section>
	)
}
export function Coach() {
	const { chat: chatId, replay, frame, draft: queued } = useSearch({ from: '/coach' })
	const navigate = useNavigate()
	const player = usePlayer()
	const { online, chats, send, error } = useHistory()
	const current = chats.find((c) => c.id === chatId)
	const [drawer, setDrawer] = useState(false)
	const draft = queued ?? (replay ? [replay] : [])
	const attached = current?.attachment ?? (chatId ? [] : draft)
	const pending = chats.flatMap((c) => c.turns).find((t) => t.state === 'pending')
	const busy = pending && pending.chat === chatId
	const end = useRef<HTMLDivElement>(null)
	const last = current?.turns.at(-1)
	useEffect(() => {
		if (last) end.current?.scrollIntoView({ block: 'end' })
	}, [last])
	const go = (chat?: string, draft?: Take[]) => {
		setDrawer(false)
		void navigate({ to: '/coach', search: { chat, draft, replay, frame } })
	}
	function fresh(takes: Take[] = []) {
		go(undefined, takes)
	}
	const history = (
		<div className="flex h-full flex-col gap-2 overflow-auto p-4">
			<Button onClick={() => fresh()}>
				<Plus data-icon="inline-start" />
				New chat
			</Button>
			<p className="mt-5 font-medium text-muted-foreground text-xs uppercase tracking-widest">
				Recent sessions
			</p>
			{!chats.length && (
				<p className="text-muted-foreground text-sm">Your first question saves a chat here.</p>
			)}
			{chats.map((c) => (
				<Button
					key={c.id}
					variant={chatId === c.id ? 'secondary' : 'ghost'}
					className="justify-start"
					onClick={() => go(c.id)}
				>
					<span className="truncate">{c.title}</span>
				</Button>
			))}
		</div>
	)
	const back = replay ?? player.take
	return (
		<div className="flex h-dvh flex-col">
			<header>
				<Sheet open={drawer} onOpenChange={setDrawer}>
					<SheetTrigger
						render={
							<Button className="md:hidden" aria-label="Chat history" variant="ghost" size="icon" />
						}
					>
						<History />
					</SheetTrigger>
					<SheetContent side="left">
						<SheetTitle className="px-4 pt-4">Chat history</SheetTitle>
						{history}
					</SheetContent>
				</Sheet>
				<MessagesSquare />
				<h1>Coach</h1>
				<span className="brand-sub">Flux Motion</span>
				<Link to="/" search={{ take: back.attempt, replay: back, frame: frame ?? player.frame }}>
					<ArrowLeft size={15} />
					Return to take {back.attempt}
				</Link>
			</header>
			<div className="flex min-h-0 flex-1">
				<nav className="hidden w-64 shrink-0 border-border border-r md:block">{history}</nav>
				<main className="flex min-w-0 flex-1 flex-col">
					<div className="flex-1 overflow-y-auto">
						<div className="mx-auto flex max-w-3xl flex-col gap-6 p-5">
							{attached.map((t) => (
								<Timeline take={t} key={JSON.stringify(t)} />
							))}
							{chatId && !current && online && (
								<p role="status">
									This chat is unavailable. Select a saved chat or start a new one.
								</p>
							)}
							{!chatId && (
								<section className="mt-8">
									<h1>{attached.length ? 'What should we review?' : 'Ask about your skating'}</h1>
									<p className="mt-2 text-muted-foreground">
										{attached.length
											? 'Pick a timestamp to replay the moment. The coach uses simulation notes.'
											: 'Attach a take or ask a general technique question.'}
									</p>
								</section>
							)}
							{current?.turns.map((t) => (
								<section key={t.id} className="flex flex-col gap-4 break-words">
									<p className="max-w-[85%] self-end whitespace-pre-wrap rounded-2xl bg-secondary px-4 py-3">
										{t.question}
									</p>
									<div>
										<p className="mb-1 text-primary text-xs">
											{t.model} · {attached.length ? 'Simulation notes' : 'General technique'}
										</p>
										<p className="whitespace-pre-wrap leading-6">
											{t.state === 'unavailable'
												? 'Model unavailable. Run pnpm start:flux:mlx, then ask again.'
												: t.state === 'interrupted'
													? 'Reply interrupted. Please ask again.'
													: t.state === 'cancelled'
														? 'Reply stopped.'
														: t.answer
															? linkedAnswer(t.answer, attached)
															: 'Reviewing…'}
										</p>
									</div>
								</section>
							))}
							<div ref={end} />
						</div>
					</div>
					<div className="mx-auto w-full max-w-3xl px-4 pb-4">
						{!online && (
							<p role="status" className="mb-2 text-muted-foreground">
								Connecting to Coach… Run pnpm dev:flux:coach in a second terminal.
							</p>
						)}
						{pending && !busy && (
							<Button variant="link" size="sm" onClick={() => go(pending.chat)}>
								View the reply in progress
							</Button>
						)}
						{error && <p role="alert">{error}</p>}
						<div className="mb-2 flex flex-wrap gap-2">
							{!chatId && draft.length > 0 && (
								<Button size="xs" variant="ghost" onClick={() => fresh()}>
									<X data-icon="inline-start" />
									Remove attachments
								</Button>
							)}
							{attached.length < 2 &&
								!attached.some((t) => JSON.stringify(t) === JSON.stringify(back)) && (
									<Button size="xs" variant="outline" onClick={() => fresh([...attached, back])}>
										{attached.length ? 'Compare in new chat' : 'Attach current take'} ·{' '}
										{back.attempt}
									</Button>
								)}
						</div>
						<Composer
							key={chatId ?? JSON.stringify(attached)}
							suggestions={
								chatId
									? []
									: attached.length === 2
										? ['Compare the two landings', 'What changed between takes?']
										: attached.length
											? ['Review my timing', 'What went well?', 'Give me one drill']
											: ['How do I practice a kickflip?', 'Explain a nollie']
							}
							disabled={!online || Boolean(pending) || Boolean(chatId && !current)}
							stop={busy ? () => send({ type: 'cancel', id: pending.id }) : undefined}
							submit={(question) => {
								const chat = chatId ?? crypto.randomUUID()
								if (
									!send({
										type: 'send',
										chat,
										id: crypto.randomUUID(),
										question,
										attachment: attached,
									})
								)
									return
								if (!chatId) go(chat)
							}}
						/>
						<p className="mt-2 text-center text-muted-foreground text-xs">
							Local prototype · Check suggestions against your replay.
						</p>
					</div>
				</main>
			</div>
		</div>
	)
}
function Composer({
	suggestions,
	submit,
	disabled,
	stop,
}: {
	suggestions: string[]
	submit: (text: string) => void
	disabled: boolean
	stop?: () => void
}) {
	const form = useForm({
		defaultValues: { message: '' },
		onSubmit: ({ value }) => {
			if (disabled || !value.message.trim()) return
			submit(value.message.trim())
			form.reset()
		},
	})
	return (
		<form
			onSubmit={(e) => {
				e.preventDefault()
				void form.handleSubmit()
			}}
		>
			{suggestions.length > 0 && (
				<div className="mb-3 flex flex-wrap gap-2">
					{suggestions.map((q) => (
						<Button
							type="button"
							key={q}
							size="sm"
							variant="secondary"
							onClick={() => {
								form.setFieldValue('message', q)
								document.getElementById('question')?.focus()
							}}
						>
							{q}
						</Button>
					))}
				</div>
			)}
			<FieldGroup>
				<form.Field name="message">
					{(field) => (
						<Field>
							<FieldLabel htmlFor="question" className="sr-only">
								Ask Coach
							</FieldLabel>
							<div className="relative">
								<Textarea
									id="question"
									placeholder="Ask Coach…"
									maxLength={1200}
									className="max-h-36 pr-14"
									value={field.state.value}
									onChange={(e) => field.handleChange(e.target.value)}
									onKeyDown={(e) => {
										if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
											e.preventDefault()
											void form.handleSubmit()
										}
									}}
								/>
								{stop ? (
									<Button
										type="button"
										className="absolute right-2 bottom-2"
										aria-label="Stop reply"
										size="icon"
										onClick={stop}
									>
										<Square />
									</Button>
								) : (
									<Button
										type="submit"
										className="absolute right-2 bottom-2"
										disabled={disabled || !field.state.value.trim()}
										aria-label="Send"
										size="icon"
									>
										<ArrowUp />
									</Button>
								)}
							</div>
						</Field>
					)}
				</form.Field>
			</FieldGroup>
		</form>
	)
}
