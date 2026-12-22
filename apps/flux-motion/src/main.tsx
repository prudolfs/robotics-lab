import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { z } from 'zod'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Coach } from './coach'
import { Garage, probe } from './garage'
import { usePlayer } from './player'
import { frameSchema, takeSchema } from './simulation'
import { Workbench } from './workbench'
import './styles.css'

const search = z.object({
	take: z.int().positive().optional(),
	frame: frameSchema.optional(),
	replay: takeSchema.optional(),
})
const root = createRootRoute()
const home = createRoute({
	getParentRoute: () => root,
	path: '/',
	validateSearch: search,
	component: Home,
})
const coach = createRoute({
	getParentRoute: () => root,
	path: '/coach',
	validateSearch: search.extend({
		chat: z.uuid().optional(),
		draft: z.array(takeSchema).max(2).optional(),
	}),
	component: Coach,
})
const router = createRouter({ routeTree: root.addChildren([home, coach]) })
declare module '@tanstack/react-router' {
	interface Register {
		router: typeof router
	}
}
function Home() {
	const { take, frame, replay } = home.useSearch()
	useLayoutEffect(() => {
		if (replay) usePlayer.setState({ take: replay })
		const player = usePlayer.getState()
		if (frame !== undefined && (!take || take === player.take.attempt)) player.seek(frame)
	}, [take, frame, replay])
	return <Workbench />
}
const queries = new QueryClient()
createRoot(document.getElementById('root') as HTMLElement).render(
	probe ? (
		<div className="screen">
			<Garage />
		</div>
	) : (
		<TooltipProvider delay={350}>
			<QueryClientProvider client={queries}>
				<RouterProvider router={router} />
			</QueryClientProvider>
		</TooltipProvider>
	),
)
