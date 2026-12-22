import { Database } from 'bun:sqlite'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chat, client, type Reply } from '../flux-motion/src/contracts'
import { lesson } from '../flux-motion/src/lesson'
import { makeTake, type Take } from '../flux-motion/src/simulation'
import { rubric, technique } from './lessons'
import { type Generate, generate } from './provider'
import { history, insert } from './queries'

function observations(takes: Take[]) {
	return takes
		.map((t) => {
			const replay = makeTake(t.settings, t.attempt, t.seed)
			if (JSON.stringify(replay) !== JSON.stringify(t)) throw Error('Invalid take')
			return (
				`Take ${t.attempt}, ${t.settings.stance} ${t.settings.setup} ${t.settings.trick}, ${t.bail ?? t.result}. ` +
				lesson(t) +
				' ' +
				t.events.map((e) => `${e.name} at ${(e.frame / 120).toFixed(3)} s`).join(', ')
			)
		})
		.join('\n')
}
export function serve(file: string, port = 8097, provider: Generate = generate) {
	const db = new Database(file, { create: true })
	db.exec('PRAGMA foreign_keys=ON')
	db.transaction(() => db.exec(readFileSync(join(import.meta.dir, 'migration.sql'), 'utf8')))()
	db.exec("UPDATE turns SET state='interrupted' WHERE state='pending'")
	const turns = db.query('SELECT * FROM turns WHERE chat=? ORDER BY rowid')
	const pending = new Map<string, AbortController>()
	const partial = new Map<string, string>()
	const list = () =>
		history.runSync(db).map((row) =>
			chat.parse({
				...row,
				attachment: JSON.parse(row.attachment),
				turns: turns.all(row.id).map((item) => {
					const t = chat.shape.turns.element.parse(item)
					return { ...t, answer: partial.get(t.id) ?? t.answer }
				}),
			}),
		)
	const publish = (data: Reply) => server.publish('coach', JSON.stringify(data))
	const refresh = () => publish({ type: 'history', chats: list() })
	const server = Bun.serve<undefined>({
		hostname: '127.0.0.1',
		port,
		fetch(req, s) {
			if (
				!/^http:\/\/(127\.0\.0\.1|localhost):(8096|4196)$/.test(req.headers.get('origin') ?? '') ||
				new URL(req.url).pathname !== '/coach-ws'
			)
				return new Response('Forbidden', { status: 403 })
			if (!s.upgrade(req)) return new Response('WebSocket required', { status: 400 })
		},
		websocket: {
			maxPayloadLength: 32768,
			open(ws) {
				ws.subscribe('coach')
			},
			async message(ws, raw) {
				const send = (event: Reply) => ws.send(JSON.stringify(event))
				try {
					const msg = client.parse(JSON.parse(raw.toString()))
					if (msg.type === 'history') {
						send({ type: 'history', chats: list() })
						return
					}
					if (msg.type === 'cancel') {
						pending.get(msg.id)?.abort()
						return
					}
					const { id, chat: chatId, attachment, question } = msg
					if (db.query('SELECT id FROM turns WHERE id=?').get(id)) {
						send({ type: 'history', chats: list() })
						return
					}
					const prior = db.query('SELECT attachment,notes FROM chats WHERE id=?').get(chatId) as {
						attachment: string
						notes: string
					} | null
					const snapshot = JSON.stringify(attachment)
					if (prior && prior.attachment !== snapshot) throw Error('Changed take')
					if (pending.size) {
						send({
							type: 'error',
							message: 'One reply is running. Wait for it to finish or stop it first.',
						})
						return
					}
					const notes = prior?.notes ?? observations(attachment)
					const context = turns
						.all(chatId)
						.map((row) => chat.shape.turns.element.parse(row))
						.filter((row) => row.state === 'complete')
						.slice(-3)
						.map((row) => `User: ${row.question}\nCoach: ${row.answer}`)
						.join('\n')
					db.transaction(() => {
						if (!prior)
							insert.runSync(db, {
								1: chatId,
								2: question.slice(0, 55),
								3: snapshot,
								4: notes,
								5: Date.now(),
							})
						else db.query('UPDATE chats SET updated=? WHERE id=?').run(Date.now(), chatId)
						db.query(
							"INSERT INTO turns(id,chat,question,state,model) VALUES (?,?,?,'pending',?)",
						).run(id, chatId, question, 'Qwen3-VL 2B · MLX 4-bit')
					})()
					const controller = new AbortController()
					pending.set(id, controller)
					refresh()
					let answer = ''
					let state = 'complete'
					try {
						const prompt = [
							rubric,
							attachment.some(
								(t) => t.settings.trick.includes('kickflip') || t.settings.trick === 'Kickflip',
							)
								? technique
								: '',
							notes
								? `Simulation notes only. No video was provided.\n${notes}`
								: 'General technique only. No take attached.',
							context,
							`User: ${question}\nCoach:`,
						].join('\n')
						await provider(prompt, controller.signal, (text) => {
							if (controller.signal.aborted) return
							answer += text
							partial.set(id, answer)
							publish({ type: 'delta', chat: chatId, id, text })
						})
						controller.signal.throwIfAborted()
						if (!answer.trim()) throw Error('Empty')
					} catch {
						state = controller.signal.aborted ? 'cancelled' : answer ? 'interrupted' : 'unavailable'
					} finally {
						pending.delete(id)
						partial.delete(id)
					}
					db.query("UPDATE turns SET state=?,answer=? WHERE id=? AND state='pending'").run(
						state,
						state === 'complete' ? answer : '',
						id,
					)
					refresh()
					if (state === 'complete') publish({ type: 'complete', id })
				} catch {
					send({
						type: 'error',
						message: 'Could not open this request. Check the take and try again.',
					})
				}
			},
		},
	})
	return { server, db }
}
if (import.meta.main) {
	const dir = join(import.meta.dir, 'runtime')
	mkdirSync(dir, { recursive: true })
	serve(join(dir, 'coach.sqlite'))
	process.stdout.write('Coach listening on 127.0.0.1:8097\n')
}
