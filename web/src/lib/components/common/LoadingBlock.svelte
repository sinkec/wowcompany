<script lang="ts">
	// Nalaganje (pravilnik §5): Skeleton vrstice namesto besedila »loading…«. `label` bere bralnik zaslona.
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';

	let {
		rows = 3,
		height = 'h-10',
		label = 'Loading…',
		class: cls = ''
	}: { rows?: number; height?: string; label?: string; class?: string } = $props();
</script>

<div class="flex flex-col gap-2 {cls}" role="status" aria-busy="true" aria-label={label}>
	{#each { length: rows }, i (i)}
		<Skeleton class="{height} w-full" />
	{/each}
</div>
