import {
	createRootRoute,
	createRoute,
	createRouter,
	Link,
	RouterProvider,
} from '@tanstack/react-router'
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { z } from 'zod'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Garage, probe } from './garage'
import { usePlayer } from './player'
import { frameSchema } from './simulation'
import { Workbench } from './workbench'
import './styles.css'

const search = z.object({ take: z.int().positive().optional(), frame: frameSchema.optional() })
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
	validateSearch: search,
	component: Coach,
})
const router = createRouter({ routeTree: root.addChildren([home, coach]) })
declare module '@tanstack/react-router' {
	interface Register {
		router: typeof router
	}
}
function Home() {
	const { take, frame } = home.useSearch()
	useEffect(() => {
		const player = usePlayer.getState()
		if (frame !== undefined && (!take || take === player.take.attempt)) player.seek(frame)
	}, [take, frame])
	return <Workbench />
}
function Coach() {
	const { take, frame } = usePlayer()
	return (
		<main className="grid min-h-screen place-content-center gap-4">
			<h1>Coach</h1>
			<p>Coaching is planned for a later phase.</p>
			<Link className="text-primary" to="/" search={{ take: take.attempt, frame }}>
				Return to take {take.attempt} · Frame {frame}
			</Link>
		</main>
	)
}
createRoot(document.getElementById('root') as HTMLElement).render(
	probe ? (
		<div className="screen">
			<Garage />
		</div>
	) : (
		<TooltipProvider delay={350}>
			<RouterProvider router={router} />
		</TooltipProvider>
	),
)
