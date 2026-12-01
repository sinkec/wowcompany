<script lang="ts">
	// Značka izida runa (Cleared / 3/5 bosses / wipes) – ena komponenta za seznam, vrstico in stran runa.
	import { resultBadge } from '#lib/runs.js';
	import { TONE_BADGE, TONE_TEXT } from '#lib/tones.js';

	let {
		result,
		size = 'xs',
		plain = false,
		wipes = true
	}: {
		result: { bossesKilled: number; bossesTotal: number | null; wipes: number; cleared: boolean };
		size?: 'xs' | 'sm';
		/** samo obarvano besedilo (gosta vrstica), brez okvirja */
		plain?: boolean;
		/** pokaži še značko s številom wipeov */
		wipes?: boolean;
	} = $props();
	const badge = $derived(resultBadge(result));
	const text = $derived(size === 'sm' ? 'text-sm' : 'text-xs');
</script>

{#if plain}
	<span class={TONE_TEXT[badge.tone]}>{badge.text}</span>
{:else}
	<span class="rounded border px-2 py-0.5 font-semibold {text} {TONE_BADGE[badge.tone]}"
		>{badge.text}</span
	>
	{#if wipes && result.wipes}
		<span class="rounded border px-2 py-0.5 {text} {TONE_BADGE.bad}"
			>💀 {result.wipes} wipe{result.wipes === 1 ? '' : 's'}</span
		>
	{/if}
{/if}
