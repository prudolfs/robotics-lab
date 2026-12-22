import type { Take } from './simulation'

// Cues describe the authored motion only. A replay marker cannot explain a fall.
export function lesson(take: Take) {
	const turn = take.settings.trick
	const flick = take.settings.setup === 'Nollie' ? 'rear' : 'front'
	if (take.bail === 'Under-rotation')
		return 'The board starts to flip, but the shoes step off before the deck turns all the way. Watch the grip tape at Step off. Try a slower approach and look for the grip before committing to a catch.'
	if (take.bail === 'Kick-away')
		return 'You reached the catch, then pushed the deck away. Compare Catch with Kick away. Next time, aim both soles over the bolts as the board levels.'
	if (take.bail)
		return 'You brought the board back under your feet. Replay the catch through the bail to see where you separate. Try a low straight ollie and focus on staying centered over the trucks.'
	if (turn === 'Kickflip')
		return `You caught the board and rode away. Replay Flick through Catch to check when the ${flick} shoe returns. Try to repeat that timing on a lower pop and land over the bolts.`
	return 'You stayed on the board through landing. Compare the catch with touchdown. Repeat the trick low and aim to roll away along the same line.'
}
