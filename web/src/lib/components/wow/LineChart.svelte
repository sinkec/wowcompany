<script lang="ts">
	// Ena serija na graf (naslov jo poimenuje, brez legende): stopničasta črta s polnilom v prelivu,
	// navpična črta + tooltip ob kazalcu. shadcn `chart` + LayerChart; barva iz tokena (privzeto --chart-1).
	import { AreaChart, LinearGradient } from 'layerchart';
	import { curveStepAfter } from 'd3-shape';
	import * as Chart from '#lib/components/ui/chart/index.js';
	import EmptyState from '#lib/components/common/EmptyState.svelte';
	import { fmtDayMonth, fmtDateTime } from '#lib/datetime.svelte.js';
	import { fmt } from '#lib/format.js';
	import { prefersReducedMotion } from '#lib/motion.js';

	let {
		title,
		points,
		color = 'var(--chart-1)',
		format = (n: number) => fmt(n),
		empty = 'Not enough history yet. Go play, then log out.'
	}: {
		title: string;
		points: { t: number; v: number }[];
		color?: string;
		format?: (n: number) => string;
		empty?: string;
	} = $props();

	// zadnja vrednost velja do zdaj
	const data = $derived(
		points.length
			? [...points, { t: Date.now(), v: points[points.length - 1].v }].map((p) => ({
					date: new Date(p.t),
					v: p.v
				}))
			: []
	);
	const config = $derived({ v: { label: title, color } } satisfies Chart.ChartConfig);
	const gradientId = $props.id();
</script>

<figure class="wow-frame rounded-lg p-4">
	<figcaption class="mb-2 flex items-baseline justify-between">
		<span class="text-sm font-semibold text-primary">{title}</span>
		{#if points.length}<span class="text-sm tabular-nums"
				>{format(points[points.length - 1].v)}</span
			>{/if}
	</figcaption>
	{#if points.length < 2}
		<EmptyState bare class="h-44">{empty}</EmptyState>
	{:else}
		<Chart.Container
			{config}
			class="aspect-auto h-44 w-full min-w-0 overflow-hidden"
			role="img"
			aria-label={title}
		>
			<AreaChart
				{data}
				x="date"
				y="v"
				yNice
				padding={{ top: 4, right: 8, bottom: 24, left: 36 }}
				series={[{ key: 'v', label: title, color }]}
				axis
				grid={{ y: true, x: false }}
				props={{
					area: {
						curve: curveStepAfter,
						fill: `url(#${gradientId})`,
						line: { class: 'stroke-2', stroke: color },
						motion: prefersReducedMotion() ? undefined : 'tween'
					},
					xAxis: { format: (d: Date) => fmtDayMonth(+d), ticks: 4 },
					yAxis: { format: (n: number) => format(Math.round(n)), ticks: 4 },
					highlight: { points: { r: 4, fill: color, class: 'stroke-card stroke-2' } }
				}}
			>
				{#snippet belowMarks()}
					<LinearGradient
						id={gradientId}
						vertical
						stops={[
							[0, `color-mix(in oklch, ${color} 35%, transparent)`],
							[1, 'transparent']
						]}
					/>
				{/snippet}
				{#snippet tooltip()}
					<Chart.Tooltip
						indicator="line"
						labelFormatter={(d: Date) => fmtDateTime(+d)}
						valueFormatter={format}
					/>
				{/snippet}
			</AreaChart>
		</Chart.Container>
	{/if}
</figure>
