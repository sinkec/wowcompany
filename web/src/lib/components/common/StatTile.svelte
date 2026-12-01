<script lang="ts">
	// Ploščica s številko (KPI): oznaka, vrednost, po želji opomba. Ob prvem prikazu prešteje do vrednosti
	// (lib/motion.ts, spoštuje reduce-motion), če je vrednost število.
	import { countUp } from '#lib/motion.js';
	import { fmt } from '#lib/format.js';

	let {
		label,
		value,
		hint,
		format = (n: number) => fmt(n),
		valueClass = '',
		class: cls = ''
	}: {
		label: string;
		value: number | string | null | undefined;
		hint?: string;
		format?: (n: number) => string;
		valueClass?: string;
		class?: string;
	} = $props();
</script>

<div class="min-w-0 {cls}">
	<dt class="stat-label">{label}</dt>
	{#if typeof value === 'number'}
		{#key value}<dd class="stat-value {valueClass}" {@attach countUp(value, format)}>
				{format(value)}
			</dd>{/key}
	{:else}
		<dd class="stat-value {valueClass}">{value ?? '–'}</dd>
	{/if}
	{#if hint}<dd class="text-xs text-muted-foreground">{hint}</dd>{/if}
</div>
