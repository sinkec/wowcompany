<script lang="ts">
	// Časovnica runa (shadcn `chart` + LayerChart): na sekundo po igralcih (barva razreda), boss boji
	// osenčeni (wipe rdeče), skupna os. Replay: kazalec predvajanja, prihodnost zatemnjena, vsote do tega
	// trenutka; klik ali vlečenje po grafu premakne predvajanje.
	import { LineChart, type ChartState } from 'layerchart';
	import { curveMonotoneX } from 'd3-shape';
	import * as Chart from '#lib/components/ui/chart/index.js';
	import { Toggle } from '#lib/components/ui/toggle/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import EmptyState from '#lib/components/common/EmptyState.svelte';
	import { classColor } from '#lib/wow.js';
	import { fmtDuration, fmtNum } from '#lib/format.js';

	type Series = { slug: string; damage: number[]; healing: number[]; taken: number[] };
	type Segment = { kind: string; name: string; startMs: number; endMs: number; result: string };
	let {
		timeline,
		segments,
		names,
		classes,
		cursorMs = null,
		onseek
	}: {
		timeline: { bucketMs: number; players: Series[] };
		segments: Segment[];
		names: Record<string, string>;
		classes: Record<string, number | null>;
		/** replay: trenutek predvajanja (črta, prihodnost zatemnjena, vsote do tega trenutka) */
		cursorMs?: number | null;
		/** replay: klik/vlečenje po grafu premakne predvajanje */
		onseek?: (ms: number) => void;
	} = $props();

	const LABEL = { damage: 'Damage', healing: 'Healing', taken: 'Damage taken' } as const;
	type Metric = keyof typeof LABEL;
	let metric = $state<Metric>('damage');
	let hidden = $state<Record<string, boolean>>({});

	const bucket = $derived(timeline.bucketMs);
	const n = $derived(Math.max(1, ...timeline.players.map((p) => p.damage.length)));
	const total = $derived(n * bucket);
	const shown = $derived(timeline.players.filter((p) => p[metric].some((v) => v > 0)));
	const bosses = $derived(segments.filter((s) => s.kind === 'boss'));
	const cursorBucket = $derived(cursorMs == null ? null : Math.floor(cursorMs / bucket));
	const sums = $derived(
		Object.fromEntries(
			shown.map((p) => [
				p.slug,
				p[metric]
					.slice(0, cursorBucket === null ? undefined : cursorBucket + 1)
					.reduce((a, b) => a + b, 0)
			])
		)
	);
	// barva = razred (identiteta junaka); junak brez znanega razreda dobi barvo grafa --chart-1…5
	const colorOf = $derived.by(() => {
		const out: Record<string, string> = {};
		let k = 0;
		for (const p of timeline.players)
			out[p.slug] = classes[p.slug]
				? classColor(classes[p.slug] ?? undefined)
				: `var(--chart-${(k++ % 5) + 1})`;
		return out;
	});
	// 10-sekundni koraki so nazobčani: prikaz = drseče povprečje ~30 s (vsote ostanejo točne)
	const win = $derived(Math.max(1, Math.round(30_000 / bucket)));
	const smooth = (xs: number[]) =>
		xs.map((_, i) => {
			const a = Math.max(0, i - Math.floor(win / 2));
			const b = Math.min(xs.length, a + win);
			let t = 0;
			for (let j = a; j < b; j++) t += xs[j];
			return t / (b - a);
		});
	const ranked = $derived([...shown].sort((a, b) => (sums[b.slug] ?? 0) - (sums[a.slug] ?? 0)));

	// vrstica na korak: { ms, <slug>: na sekundo }
	const data = $derived.by(() => {
		const perSec = 1000 / bucket;
		const cols = shown.map((p) => [p.slug, smooth(p[metric])] as const);
		return Array.from({ length: n }, (_, i) => {
			const row: Record<string, number> = { ms: (i + 0.5) * bucket };
			for (const [slug, xs] of cols) row[slug] = (xs[i] ?? 0) * perSec;
			return row;
		});
	});
	const visible = $derived(shown.filter((p) => !hidden[p.slug]));
	const series = $derived(
		visible.map((p) => ({ key: p.slug, label: names[p.slug] ?? p.slug, color: colorOf[p.slug] }))
	);
	const config = $derived(
		Object.fromEntries(
			shown.map((p) => [p.slug, { label: names[p.slug] ?? p.slug, color: colorOf[p.slug] }])
		) satisfies Chart.ChartConfig
	);

	// imena bossov zgoraj, brez prekrivanja (~6.5 px na znak pri text-xs)
	function bossLabels(x: (v: number) => number) {
		const out: { name: string; px: number }[] = [];
		let lastEnd = -Infinity;
		let lastName = '';
		for (const b of bosses) {
			const px = x(b.startMs) + 3;
			if (px < lastEnd + 6 || b.name === lastName) continue;
			out.push({ name: b.name, px });
			lastEnd = px + b.name.length * 6.5;
			lastName = b.name;
		}
		return out;
	}

	// klik/vlečenje -> čas predvajanja
	let context = $state<ChartState<Record<string, number>>>();
	let dragging = false;
	function seekAt(e: PointerEvent) {
		if (!onseek || !context) return;
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const px = Math.min(context.width, Math.max(0, e.clientX - r.left - context.padding.left));
		onseek(Math.max(0, Math.min(total, Number(context.xScale.invert?.(px) ?? 0))));
	}
</script>

<div class="space-y-3">
	<div class="flex flex-wrap items-center gap-2 text-sm">
		<ToggleGroup.Root
			type="single"
			variant="outline"
			size="sm"
			aria-label="Metric"
			bind:value={() => metric, (v) => v && (metric = v as Metric)}
		>
			{#each Object.entries(LABEL) as [k, label] (k)}
				<ToggleGroup.Item value={k}>{label}</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
		<span class="ml-auto text-xs text-muted-foreground">
			per second{win > 1 ? `, ${(win * bucket) / 1000} s average` : ''} · shaded = boss fights{#if bosses.some((b) => b.result === 'wipe')},
				red = wipes{/if}
		</span>
	</div>

	{#if !shown.length}
		<EmptyState
			>Nobody did any {metric === 'taken' ? 'tanking' : metric}. Impressive, in a way.</EmptyState
		>
	{:else}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class={onseek ? 'cursor-ew-resize touch-none' : ''}
			onpointerdown={(e) => {
				if (!onseek) return;
				dragging = true;
				(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
				seekAt(e);
			}}
			onpointermove={(e) => dragging && seekAt(e)}
			onpointerup={() => (dragging = false)}
			onpointerleave={() => (dragging = false)}
		>
			<Chart.Container
				{config}
				class="aspect-auto h-64 w-full min-w-0 overflow-hidden"
				role="img"
				aria-label="{LABEL[metric]} per second over the run"
			>
				<LineChart
					{data}
					x="ms"
					xDomain={[0, total]}
					yDomain={[0, null]}
					yNice
					padding={{ top: 4, right: 12, bottom: 24, left: 44 }}
					{series}
					axis
					grid={{ y: true, x: false }}
					bind:context
					props={{
						spline: { curve: curveMonotoneX, class: 'stroke-2' },
						xAxis: { format: (v: number) => fmtDuration(v), ticks: 6 },
						yAxis: { format: (v: number) => fmtNum(v), ticks: 5 },
						highlight: { points: { r: 3, class: 'stroke-card stroke-2' } }
					}}
				>
					{#snippet belowMarks({ context: c })}
						<g aria-hidden="true">
							{#each bosses as b, i (i)}
								{@const x0 = c.xScale(b.startMs)}
								<rect
									x={x0}
									y={0}
									width={Math.max(2, c.xScale(b.endMs) - x0)}
									height={c.height}
									class={b.result === 'wipe' ? 'fill-destructive/15' : 'fill-primary/15'}
								/>
							{/each}
							{#each bossLabels(c.xScale) as l (l.px)}
								<text x={l.px} y={12} class="fill-muted-foreground text-xs">{l.name}</text>
							{/each}
						</g>
					{/snippet}
					{#snippet aboveMarks({ context: c })}
						{#if cursorMs != null}
							{@const px = Math.min(c.width, Math.max(0, c.xScale(cursorMs)))}
							<g aria-hidden="true" class="pointer-events-none">
								<rect
									x={px}
									y={0}
									width={Math.max(0, c.width - px)}
									height={c.height}
									class="fill-card/60"
								/>
								<line x1={px} x2={px} y1={0} y2={c.height} class="stroke-foreground stroke-2" />
								<circle cx={px} cy={0} r={4} class="fill-foreground" />
							</g>
						{/if}
					{/snippet}
					{#snippet tooltip()}
						<Chart.Tooltip
							sort
							labelFormatter={(ms: number) => {
								const i = Math.floor(ms / bucket);
								return `${fmtDuration(i * bucket)}–${fmtDuration((i + 1) * bucket)}`;
							}}
							valueFormatter={(v) => `${fmtNum(v)}/s`}
						/>
					{/snippet}
				</LineChart>
			</Chart.Container>
		</div>
		<!-- legenda = vsote (do kazalca v replayu); klik skrije/pokaže junaka -->
		<ul class="flex flex-wrap gap-2" aria-label="Totals">
			{#each ranked as p (p.slug)}
				{@const c = colorOf[p.slug]}
				<li>
					<Toggle
						variant="outline"
						size="sm"
						class="gap-2 text-xs aria-pressed:bg-transparent data-[state=off]:opacity-40"
						aria-label="{hidden[p.slug] ? 'Show' : 'Hide'} {names[p.slug] ?? p.slug}"
						bind:pressed={() => !hidden[p.slug], (on) => (hidden = { ...hidden, [p.slug]: !on })}
					>
						<span class="size-2.5 rounded-full" style="background: {c}"></span>
						<span class="font-semibold">{names[p.slug] ?? p.slug}</span>
						<span class="text-muted-foreground tabular-nums">{fmtNum(sums[p.slug] ?? 0)}</span>
					</Toggle>
				</li>
			{/each}
		</ul>
	{/if}
</div>
