<script lang="ts">
	// Office → System → Security: varnostni dnevnik (zavrnjene zahteve + revizija admin dejanj).
	// Strežnik: convex/security.ts, lib/securityLog.ts; pravila v docs/SECURITY.md.
	import EmptyState from '#lib/components/common/EmptyState.svelte';
	import LoadingBlock from '#lib/components/common/LoadingBlock.svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '#convex/_generated/api.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import SimpleSelect from '#lib/components/form/SimpleSelect.svelte';
	import { fmtWhen } from '#lib/datetime.svelte.js';
	import { hourNow } from '#lib/calendar.js';

	const KINDS: Record<string, { label: string; tone: string; tip: string }> = {
		unauthorized: { label: 'Bad token', tone: 'text-destructive', tip: 'Unknown, revoked or missing device token.' },
		forbidden: { label: 'Not a member', tone: 'text-destructive', tip: 'A device of someone who is no longer a member.' },
		rate_limited: { label: 'Too fast', tone: 'text-warning', tip: 'More requests than any human needs.' },
		bad_request: { label: 'Junk data', tone: 'text-warning', tip: 'Data that makes no sense: a script or a broken app.' },
		bad_signature: { label: 'Fake Discord', tone: 'text-destructive', tip: 'A request claiming to be Discord, with a wrong or stale signature.' },
		admin: { label: 'Admin action', tone: 'text-primary', tip: 'Who changed what in the Office.' }
	};

	let kind = $state('all');
	const log = useQuery(api.security.recent, () => ({
		now: hourNow(),
		...(kind === 'all' ? {} : { kind })
	}));
	const rejected = $derived(
		Object.entries(log.data?.last24h ?? {})
			.filter(([k]) => k !== 'admin')
			.reduce((n, [, c]) => n + c, 0)
	);
</script>

<Card.Root class="space-y-4 p-5">
	<div class="flex flex-wrap items-center gap-3">
		<div class="min-w-0 flex-1">
			<div class="font-display text-lg text-primary">Security log</div>
			<p class="text-sm text-muted-foreground">
				Knocks on the door and who moved the furniture. Kept for 30 days.
			</p>
		</div>
		<SimpleSelect
			bind:value={kind}
			label="Filter the log"
			options={[
				{ value: 'all', label: 'Everything' },
				...Object.entries(KINDS).map(([value, k]) => ({ value, label: k.label }))
			]}
			class="w-44"
		/>
	</div>

	<div class="flex flex-wrap gap-2 text-xs">
		<Badge variant={rejected > 50 ? 'destructive' : 'secondary'}>
			{rejected} rejected in the last 24 h
		</Badge>
		{#each Object.entries(log.data?.last24h ?? {}) as [k, n] (k)}
			<Badge variant="outline" class={KINDS[k]?.tone}>{KINDS[k]?.label ?? k}: {n}</Badge>
		{/each}
	</div>

	{#if log.isLoading}
		<LoadingBlock rows={4} height="h-8" label="Reading the guard's diary…" />
	{:else if !log.data?.rows.length}
		<EmptyState>Quiet. Suspiciously quiet.</EmptyState>
	{:else}
		<Table.Root>
			<Table.Header>
				<Table.Row>
					<Table.Head class="w-36">When</Table.Head>
					<Table.Head class="w-32">What</Table.Head>
					<Table.Head>Where</Table.Head>
					<Table.Head>Detail</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each log.data.rows as r (r.id)}
					<Table.Row>
						<Table.Cell class="text-xs whitespace-nowrap text-muted-foreground">{fmtWhen(r.at)}</Table.Cell>
						<Table.Cell class="text-xs font-semibold {KINDS[r.kind]?.tone ?? ''}">
							{KINDS[r.kind]?.label ?? r.kind}
						</Table.Cell>
						<Table.Cell class="font-mono text-xs">{r.where}</Table.Cell>
						<Table.Cell class="text-xs break-all text-muted-foreground">{r.detail}</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</Table.Root>
	{/if}
</Card.Root>
