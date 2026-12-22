import { serve } from './server'

// In-memory provider for the isolated Playwright server.
serve(':memory:', 4197, async (prompt, signal, emit) => {
	emit('Reading the take…')
	await Bun.sleep(850)
	signal.throwIfAborted()
	emit(prompt.includes('Catch at') ? ' Check the catch.' : ' Try a slow replay.')
})
