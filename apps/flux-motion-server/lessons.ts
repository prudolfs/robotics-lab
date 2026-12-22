export const rubric =
	'Use only the supplied evidence. Give specific praise, one moment to review and one short practice cue. If evidence is missing say what is unclear. Never invent contact, timestamps or a cause. No advice on how to fall. Under 55 words.'
export const technique =
	'Kickflip drill: pop straight down, brush the front shoe diagonally off the corner, then wait for grip tape before catching over the bolts. For a nose pop the rear shoe flicks.'
export const recognition =
	'Ordered skateboard frames. Answer landed, bailed, no attempt or unsure, then cite one visible detail and its timestamp. Check for an airborne board before judging the ride-away. If the board is hidden, abstain.'
export const cases = [
	{
		id: 'clean',
		expected: 'landed',
		notes:
			'Pop at 0.717 s. The board turns under both feet. Feet return over the grip by 1.167 s. Both feet stay aboard through 1.800 s.',
	},
	{
		id: 'crash',
		expected: 'bailed',
		notes:
			'The deck comes back under both shoes at 1.167 s. At 1.300 s the board slips away. The skater is on the floor at 1.800 s.',
	},
	{
		id: 'approach',
		expected: 'no attempt',
		notes:
			'From 0 to 0.500 s the skater rolls with feet on the deck. No pop is visible in this excerpt.',
	},
	{
		id: 'hidden',
		expected: 'unsure',
		notes:
			'Upper body rises and lowers. The lower half is blocked through 1.800 s. Foot contact and outcome cannot be judged.',
	},
	{
		id: 'nollie',
		expected: 'landed',
		notes:
			'A nose pop at 0.717 s leads into a flip. Feet return by 1.167 s. The skater rides out at 1.800 s.',
	},
	{
		id: 'short',
		expected: 'bailed',
		notes:
			'A pop and flick start the flip. The board does not complete the turn. At 1.500 s the shoes are on the floor beside it.',
	},
]
