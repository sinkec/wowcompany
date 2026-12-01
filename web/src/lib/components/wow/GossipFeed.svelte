<script lang="ts">
	import EmptyState from '#lib/components/common/EmptyState.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import type { FeedEvent } from '#lib/types.js';
	import { sessionHeadline } from '#convex/lib/humor.js';
	import Locked from './Locked.svelte';
	import { ago, classColor, fmt, qualityColor } from '#lib/wow.js';

	let {
		events,
		title = 'Tavern Gossip',
		showTitle = true,
		locked = false,
		class: klass = ''
	}: { events: FeedEvent[]; title?: string; showTitle?: boolean; locked?: boolean; class?: string } = $props();

	const plural = (n: number, word: string) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;
	const headline = (e: FeedEvent) => sessionHeadline(e, [...e.id].reduce((a, c) => a + c.charCodeAt(0), 0));
</script>

<Card.Root class="p-4 {klass}">
	{#if showTitle}<h3 class="mb-3 text-sm font-semibold text-primary">{title}</h3>{/if}
	{#if locked}
		<Locked what="who did what in the tavern" />
	{:else if events.length === 0}
		<EmptyState bare>
			Quiet tavern. Either everyone is online, or everyone is dead.
		</EmptyState>
	{:else}
		<ul class="space-y-3">
			{#each events as e (e.id)}
				<li class="flex gap-3">
					{#if e.avatar}
						<img src={e.avatar} alt="" class="size-9 shrink-0 rounded-full border" style="border-color: {classColor(e.classId)}" />
					{:else}
						<div class="size-9 shrink-0 rounded-full bg-muted"></div>
					{/if}
					<div class="min-w-0 text-sm">
						<p>
							<a href="/c/{e.slug}" class="font-semibold hover:underline" style="color: {classColor(e.classId)}">{e.name}</a>
							{headline(e)}
						</p>
						<p class="text-xs text-muted-foreground">
							{ago(e.at)}
							{#if e.kills}· {plural(e.kills, 'kill')}{/if}
							{#if e.quests}· {plural(e.quests, 'quest')}{/if}
							{#if e.deaths}· {plural(e.deaths, 'death')}{/if}
						</p>
						{#if e.newItems.length}
							<p class="mt-0.5 text-xs">
								looted
								{#each e.newItems.slice(0, 4) as it, i (i)}
									<span style="color: {qualityColor(it.quality)}">[{it.name}]</span>{i < Math.min(e.newItems.length, 4) - 1 ? ', ' : ''}
								{/each}
								{#if e.newItems.length > 4}and {e.newItems.length - 4} more pieces of junk{/if}
							</p>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</Card.Root>
