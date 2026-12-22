import { expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Reply, reply } from '../flux-motion/src/contracts'
import { defaults, makeTake } from '../flux-motion/src/simulation'
import { serve } from './server'

test('validates, saves a single turn, reconnects, scopes evidence and handles a stopped or missing model', async () => {
	let calls = 0
	const { server, db } = serve(':memory:', 0, async (prompt, signal, emit) => {
		calls++
		if (prompt.includes('offline')) throw Error()
		emit('Look at 1.158 s')
		if (prompt.includes('wait here'))
			await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))
		signal.throwIfAborted()
	})
	const url = `ws://127.0.0.1:${server.port}/coach-ws`
	async function connect() {
		// @ts-expect-error Bun supports custom headers on the client in addition to the DOM signature.
		const ws = new WebSocket(url, { headers: { Origin: 'http://localhost:8096' } })
		const messages: Reply[] = []
		ws.onmessage = (e) => messages.push(reply.parse(JSON.parse(e.data)))
		await new Promise((resolve) => (ws.onopen = resolve))
		async function next(type: Reply['type']) {
			for (let i = 0; i < 200; i++) {
				const msg = messages.shift()
				if (msg?.type === type) return msg
				await Bun.sleep(5)
			}
			throw Error(type)
		}
		return { ws, next, send: (msg: unknown) => ws.send(JSON.stringify(msg)) }
	}
	try {
		const a = await connect()
		a.send({ type: 'send' })
		await a.next('error')
		const msg = {
			type: 'send',
			chat: crypto.randomUUID(),
			id: crypto.randomUUID(),
			attachment: [makeTake(defaults, 1)],
			question: 'review',
		}
		a.send(msg)
		await a.next('delta')
		await a.next('complete')
		a.ws.close()
		const b = await connect()
		b.send(msg)
		const result = await b.next('history')
		if (result.type !== 'history') throw Error()
		expect(result.chats[0].turns).toHaveLength(1)
		expect(result.chats[0].turns[0].answer).toContain('1.158')
		expect(calls).toBe(1)
		b.send({ ...msg, id: crypto.randomUUID(), attachment: [makeTake(defaults, 2)] })
		await b.next('error')
		const id = crypto.randomUUID()
		b.send({ ...msg, id, question: 'wait here' })
		await b.next('delta')
		b.ws.close()
		const c = await connect()
		c.send({ type: 'history' })
		const partial = await c.next('history')
		if (partial.type !== 'history') throw Error()
		expect(partial.chats[0].turns.at(-1)).toMatchObject({
			state: 'pending',
			answer: 'Look at 1.158 s',
		})
		c.send({ type: 'cancel', id })
		await c.next('history')
		c.send({ ...msg, id: crypto.randomUUID(), question: 'offline' })
		await c.next('history')
		await c.next('history')
		expect(db.query('SELECT state FROM turns ORDER BY rowid').values()).toEqual([
			['complete'],
			['cancelled'],
			['unavailable'],
		])
		c.ws.close()
	} finally {
		await server.stop(true)
		db.close()
	}
})

test('restart preserves saved evidence and marks abandoned turns as interrupted', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'flux-coach-'))
	const file = join(dir, 'history.sqlite')
	const id = crypto.randomUUID()
	const take = makeTake(defaults, 1)
	try {
		const first = serve(file, 0)
		first.db
			.query('INSERT INTO chats VALUES(?,?,?,?,?)')
			.run(id, 'First take', JSON.stringify([take]), 'Catch at 1.158 s', 1)
		first.db
			.query("INSERT INTO turns(id,chat,question,state,model) VALUES(?,?,?,'pending',?)")
			.run(crypto.randomUUID(), id, 'How was the catch?', 'test')
		await first.server.stop(true)
		first.db.close()
		const second = serve(file, 0)
		try {
			expect(
				second.db.query('SELECT state,notes FROM chats JOIN turns ON turns.chat=chats.id').values(),
			).toEqual([['interrupted', 'Catch at 1.158 s']])
			const response = await fetch(new URL('/coach-ws', second.server.url), {
				headers: { Origin: 'https://example.org' },
			})
			expect(response.status).toBe(403)
		} finally {
			await second.server.stop(true)
			second.db.close()
		}
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
})
