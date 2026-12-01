<script lang="ts">
	// Prazno stanje (pravilnik §5): ikona, sporočilo, po želji dejanje. `framed` = v okvirju (samostojen
	// blok), `bare` = brez obrobe (že znotraj kartice), sicer črtkana obroba. Sporočila ostanejo šaljiva (app-language-and-tone).
	import type { Component, Snippet } from 'svelte';

	let {
		icon: Icon,
		framed = false,
		bare = false,
		class: cls = '',
		children,
		action
	}: {
		icon?: Component<{ class?: string }>;
		framed?: boolean;
		bare?: boolean;
		class?: string;
		children: Snippet;
		action?: Snippet;
	} = $props();
</script>

<div
	class="flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground {framed
		? 'panel'
		: bare
			? ''
			: 'rounded-lg border border-dashed'} {cls}"
>
	{#if Icon}<Icon class="size-5 text-primary/70" />{/if}
	<p class="max-w-prose italic">{@render children()}</p>
	{#if action}<div class="mt-2">{@render action()}</div>{/if}
</div>
