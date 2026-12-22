import { z } from 'zod'
import { takeSchema } from './simulation'

const id = z.uuid()
const attachment = z.array(takeSchema).max(2)
export const turn = z.object({
	id,
	chat: id,
	question: z.string(),
	answer: z.string(),
	model: z.string(),
	state: z.enum(['pending', 'complete', 'cancelled', 'interrupted', 'unavailable']),
})
export const chat = z.object({
	id,
	title: z.string(),
	attachment,
	notes: z.string(),
	turns: z.array(turn),
})
export const client = z.discriminatedUnion('type', [
	z.object({ type: z.literal('history') }),
	z.object({
		type: z.literal('send'),
		id,
		chat: id,
		attachment,
		question: z.string().trim().min(1).max(1200),
	}),
	z.object({ type: z.literal('cancel'), id }),
])
export const reply = z.discriminatedUnion('type', [
	z.object({ type: z.literal('history'), chats: z.array(chat) }),
	z.object({ type: z.literal('delta'), chat: id, id, text: z.string() }),
	z.object({ type: z.literal('complete'), id }),
	z.object({ type: z.literal('error'), message: z.string() }),
])
export type Chat = z.infer<typeof chat>
export type Client = z.infer<typeof client>
export type Reply = z.infer<typeof reply>
