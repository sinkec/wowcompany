<script lang="ts">
	import EmptyState from '#lib/components/common/EmptyState.svelte';
	import Tip from './Tip.svelte';
	import LockIcon from '@lucide/svelte/icons/lock';
	let { what = 'the juicy stuff', compact = false }: { what?: string; compact?: boolean } = $props();
</script>

{#if compact}
	<Tip text="Members only" class="items-center gap-1 text-muted-foreground">
		<LockIcon class="size-3" aria-label="Members only" />
	</Tip>
{:else}
	<EmptyState icon={LockIcon}>Members only. Sign in and get vouched for to see {what}.</EmptyState>
{/if}
