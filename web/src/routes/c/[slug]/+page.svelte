<script lang="ts">
	import * as Card from '#lib/components/ui/card/index.js';
	import { page } from '$app/state';
	import { useQuery } from 'convex-svelte';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Ghost from '@lucide/svelte/icons/ghost';
	import { api } from '#convex/_generated/api.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Progress } from '#lib/components/ui/progress/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import GossipFeed from '#lib/components/wow/GossipFeed.svelte';
	import HeroLogs from '#lib/components/wow/HeroLogs.svelte';
	import ItemSlot from '#lib/components/wow/ItemSlot.svelte';
	import LineChart from '#lib/components/wow/LineChart.svelte';
	import TalentTree from '#lib/components/wow/TalentTree.svelte';
	import Locked from '#lib/components/wow/Locked.svelte';
	import RunCard from '#lib/components/wow/RunCard.svelte';
	import { RECORD_KINDS, RECORD_LABEL, fmtNum } from '#lib/runs.js';
	import { fmtWhen } from '#lib/datetime.svelte.js';
	import type { Item, Profession, StatLine, TalentTree as Tree } from '#lib/types.js';
	import {
		COUNTER_LABELS,
		SLOTS_BOTTOM,
		SLOTS_LEFT,
		SLOTS_RIGHT,
		ago,
		classColor,
		deathTitle,
		fmt,
		kdQuip,
		weekSince
	} from '#lib/wow.js';

	const slug = $derived(page.params.slug ?? '');
	const since = weekSince();
	const q = useQuery(api.players.get, () => ({ slug, since }));
	const feed = useQuery(api.events.recent, () => ({ slug, limit: 8 }));
	const heroRuns = useQuery(api.runs.forHero, () => ({ slug, limit: 20 }));

	const c = $derived(q.data);
	const s = $derived(c?.summary);
	const d = $derived(c?.details);
	const color = $derived(classColor(s?.classId));
	const equipment = $derived((d?.equipment ?? null) as Item[] | null);
	const bySlot = $derived(Object.fromEntries((equipment ?? []).map((i) => [i.slotType, i])));
	const stats = $derived((d?.stats ?? null) as Record<string, number | string> | null);
	const professions = $derived((d?.professions ?? null) as Profession[] | null);
	const talentTrees = $derived((d?.talents ?? null) as Tree[] | null);
	const topTree = $derived(
		talentTrees?.length ? [...talentTrees].sort((a, b) => b.spent - a.spent)[0] : null
	);
	const kd = $derived(
		s?.kills != null && s?.deaths != null ? s.kills / Math.max(1, s.deaths) : null
	);

	const TABS = ['gear', 'talents', 'runs', 'logs', 'progress', 'prof', 'all'];
	// ?tab= odpre zavihek (povezave iz Discorda, lestvic …)
	let tab = $state(((t) => (t && TABS.includes(t) ? t : 'gear'))(page.url.searchParams.get('tab')));
	let statFilter = $state('');
	const statGroups = $derived.by(() => {
		const list = (d?.allStats ?? null) as StatLine[] | null;
		if (!list) return null;
		const f = statFilter.trim().toLowerCase();
		const groups = new Map<string, StatLine[]>();
		for (const l of list) {
			if (!l.value) continue; // ničle so samo šum
			if (f && !l.name.toLowerCase().includes(f) && !l.category.toLowerCase().includes(f)) continue;
			if (!groups.has(l.category)) groups.set(l.category, []);
			groups.get(l.category)!.push(l);
		}
		return [...groups];
	});
	type HistCol = 'level' | 'ilvl' | 'kills' | 'quests' | 'deaths';
	/** null = stolpec je za tega gledalca skrit */
	const hist = (k: HistCol) =>
		c?.history?.some((h) => h[k] != null)
			? c.history.filter((h) => h[k] != null).map((h) => ({ t: h.at, v: h[k] as number }))
			: null;

	const n = (k: string) => (stats ? Number(stats[k] ?? 0) : 0);
	const pct = (k: string) => `${fmt(n(k), 2)} %`;
	// stati po skupinah; ničle (spell power bojevnika, odpornosti brez opreme) in prazne skupine skrite
	const statPanel = $derived.by(() => {
		if (!stats) return [];
		const num = (label: string, k: string, digits = 0) => [label, k, fmt(n(k), digits)] as const;
		const per = (label: string, k: string) => [label, k, pct(k)] as const;
		const groups = [
			{
				h: 'Base',
				rows: [
					num('Strength', 'strength'),
					num('Agility', 'agility'),
					num('Stamina', 'stamina'),
					num('Intellect', 'intellect'),
					num('Spirit', 'spirit'),
					num('Armor', 'armor')
				]
			},
			{
				h: 'Melee / Ranged',
				rows: [
					num('Attack power', 'attackPower'),
					num('Ranged AP', 'rangedAttackPower'),
					per('Crit', 'meleeCrit'),
					per('Ranged crit', 'rangedCrit'),
					num('Main hand DPS', 'mainHandDps', 1)
				]
			},
			{
				h: 'Spells',
				rows: [
					num('Spell power', 'spellPower'),
					num('Healing', 'spellHealing'),
					per('Spell crit', 'spellCrit'),
					num('Mana regen', 'manaRegen')
				]
			},
			{
				h: 'Defense',
				rows: [
					num('Defense', 'defense'),
					per('Dodge', 'dodge'),
					per('Parry', 'parry'),
					per('Block', 'block')
				]
			},
			{
				h: 'Resistances',
				rows: [
					num('Fire', 'resistFire'),
					num('Frost', 'resistFrost'),
					num('Shadow', 'resistShadow'),
					num('Nature', 'resistNature'),
					num('Arcane', 'resistArcane')
				]
			}
		];
		return groups
			.map((g) => ({
				h: g.h,
				// 1 % spell crit = osnova vsakega razreda brez spell statov – brez pomena
				rows: g.rows
					.filter(([, k]) => n(k) > 0 && !(k === 'spellCrit' && n('spellPower') === 0 && n(k) <= 1))
					.map(([label, , v]) => [label, v] as [string, string])
			}))
			.filter((g) => g.rows.length);
	});
</script>

<svelte:head>
	{#if c}<title>{c.player.displayName} — WowCompany</title>{/if}
</svelte:head>

<div class="space-y-6">
	<a
		href="/heroes"
		class="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
	>
		<ArrowLeft class="size-4" /> back to the heroes
	</a>

	{#if q.isLoading}
		<Skeleton class="h-56 rounded-lg" />
		<Skeleton class="h-96 rounded-lg" />
	{:else if !c}
		<Card.Root class="flex flex-col items-center gap-3 p-12 text-center">
			<Ghost class="size-12 text-primary/70" />
			<h1 class="text-2xl font-semibold">Nobody here by that name</h1>
			<p class="text-muted-foreground">
				Either they quit, got kicked, or never existed. Rest in pixels.
			</p>
		</Card.Root>
	{:else}
		<!-- header -->
		<header class="wow-frame relative overflow-hidden rounded-lg">
			{#if d?.render}
				<img
					src={d.render}
					alt=""
					class="pointer-events-none absolute top-1/2 right-0 h-[260%] max-w-none -translate-y-[42%] [mask-image:linear-gradient(to_left,black_60%,transparent)] opacity-40 md:right-[2%] md:opacity-90"
				/>
			{/if}
			<div class="absolute inset-x-0 top-0 h-1" style="background: {color}"></div>
			<div class="relative flex flex-col gap-3 p-6 md:min-h-56">
				<div class="flex items-start gap-4">
					{#if s?.avatar}
						<img
							src={s.avatar}
							alt=""
							class="size-20 rounded-full border-2"
							style="border-color: {color}"
						/>
					{/if}
					<div>
						<h1 class="text-3xl font-semibold md:text-4xl" style="color: {color}">
							{c.player.displayName}
						</h1>
						{#if s}
							<p class="text-lg">Level {s.level} {s.race ?? ''} {s.className ?? ''}</p>
							<p class="text-sm text-muted-foreground">
								{[
									s.talentBuild ? `${s.talentSpec} ${s.talentBuild}` : null,
									s.guild ? `<${s.guild}>` : null,
									s.faction,
									s.ruleset,
									s.lastLogin ? `last seen ${ago(s.lastLogin)}` : null
								]
									.filter(Boolean)
									.join(' · ')}
							</p>
						{:else}
							<p class="text-muted-foreground italic">
								Blizzard hasn't coughed up any data yet. Log out, hero.
							</p>
						{/if}
					</div>
				</div>
				{#if s?.deaths != null}
					<p class="mt-auto font-display text-sm text-primary">“{deathTitle(s.deaths)}”</p>
				{/if}
			</div>
		</header>

		{#if s}
			<!-- quick tiles -->
			<section class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
				{#each [{ l: 'Item level', v: s.ilvlEquipped, unknown: s.ilvlEquipped === 0, sub: s.ilvlEquipped === 0 ? 'Blizzard stopped telling. The WowCompany addon knows.' : s.ilvlAverage ? `best owned ${s.ilvlAverage}` : '' }, { l: 'Things murdered', v: s.kills, sub: c.week?.kills ? `+${fmt(c.week.kills)} this week` : '' }, { l: 'Deaths', v: s.deaths, sub: kd != null ? `K/D ${fmt(kd, 1)} · ${kdQuip(kd)}` : '' }, { l: 'Quests', v: s.quests, sub: c.week?.quests ? `+${fmt(c.week.quests)} this week` : 'unpaid labor' }, { l: 'Honorable kills', v: s.honorableKills, sub: 'honor is relative' }, { l: 'Health', v: stats ? n('health') : null, sub: stats ? `${fmt(n('power'))} ${stats.powerType ?? ''}` : '' }] as t (t.l)}
					<Card.Root class="p-3">
						<div class="text-xs text-muted-foreground">{t.l}</div>
						<div class="stat-value">
							{#if t.v == null}<Locked compact />{:else if 'unknown' in t && t.unknown}–{:else}{fmt(t.v)}{/if}
						</div>
						{#if t.sub}<div class="text-xs leading-snug text-muted-foreground italic">
								{t.sub}
							</div>{/if}
					</Card.Root>
				{/each}
			</section>

			<Tabs.Root bind:value={tab}>
				<Tabs.List class="flex-wrap">
					<Tabs.Trigger value="gear">Gear & Stats</Tabs.Trigger>
					<Tabs.Trigger value="talents">Talents</Tabs.Trigger>
					<Tabs.Trigger value="runs">Dungeon Runs</Tabs.Trigger>
					<Tabs.Trigger value="logs">Logs</Tabs.Trigger>
					<Tabs.Trigger value="progress">Progress</Tabs.Trigger>
					<Tabs.Trigger value="prof">Professions</Tabs.Trigger>
					<Tabs.Trigger value="all">Every Stat Ever</Tabs.Trigger>
				</Tabs.List>

				<!-- LOGS: Company Parses po bossih -->
				<Tabs.Content value="logs" class="mt-4 space-y-3">
					<!-- bits-ui riše vse zavihke: poizvedba za parse naj teče šele, ko je zavihek odprt (DB I/O) -->
					{#if tab === 'logs'}<HeroLogs {slug} />{/if}
				</Tabs.Content>

				<!-- DUNGEON RUNS -->
				<Tabs.Content value="runs" class="mt-4 space-y-3">
					<!-- osebni rekordi (tudi open world) so neodvisni od tega, ali ima junak kak run -->
					{#if heroRuns.data?.records?.length}
						<Card.Root class="p-4">
							<h3 class="text-sm font-semibold text-primary">Personal Records</h3>
							<p class="text-xs text-muted-foreground italic">
								biggest numbers ever caught on a combat log, dungeons and open world. screenshots or
								it didn't happen.
							</p>
							<div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
								{#each RECORD_KINDS as kind (kind)}
									{@const r = heroRuns.data.records.find((x) => x.kind === kind)}
									{#if r}
										<!-- rekord iz runa vodi na run; rekord iz open worlda nima kam -->
										<svelte:element
											this={r.runId ? 'a' : 'div'}
											href={r.runId ? `/runs/${r.runId}?tab=numbers` : undefined}
											class="block rounded-md border border-border p-3 transition-colors {r.runId
												? 'hover:border-primary/60'
												: ''}"
										>
											<div class="eyebrow">
												{RECORD_LABEL[kind].title}
											</div>
											<div class="text-2xl font-semibold text-primary tabular-nums">
												{fmtNum(r.amount)}
											</div>
											<div class="text-sm">
												{r.spell}{#if r.pet}<span class="text-xs text-muted-foreground">
														(pet)</span
													>{/if}
												{#if r.unit}<span class="text-muted-foreground">
														{RECORD_LABEL[kind].prep}</span
													>
													{r.unit}{/if}
											</div>
											<div class="text-xs text-muted-foreground">
												{#if r.world}<span class="text-primary/80">Open world</span>{r.zone
														? ` · ${r.zone}`
														: ''}{:else}{r.zone ?? 'Some dungeon'}{/if}
												· {fmtWhen(r.at)}
											</div>
										</svelte:element>
									{/if}
								{/each}
							</div>
						</Card.Root>
					{/if}
					{#if heroRuns.data?.locked}
						<Locked what="their dungeon runs (and how often they died in them)" />
					{:else if heroRuns.data && !heroRuns.data.runs.length}
						<Card.Root class="p-6 text-center text-sm text-muted-foreground">
							No recorded dungeon runs. Either they never set foot in one, or nobody in their party
							runs the
							<a href="/link" class="text-primary hover:underline">Companion</a>. The dead tell no
							tales.
						</Card.Root>
					{:else}
						{#each heroRuns.data?.runs ?? [] as run (run.id)}
							<RunCard {run} highlight={slug} />
						{/each}
					{/if}
				</Tabs.Content>

				<!-- gear + stats -->
				<Tabs.Content value="gear" class="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
					<Card.Root class="p-4">
						{#if equipment}
							<div class="grid gap-x-6 sm:grid-cols-2">
								<div>
									{#each SLOTS_LEFT as sl (sl)}<ItemSlot slot={sl} item={bySlot[sl]} />{/each}
								</div>
								<div>
									{#each SLOTS_RIGHT as sl (sl)}<ItemSlot
											slot={sl}
											item={bySlot[sl]}
											align="right"
										/>{/each}
								</div>
							</div>
							<div class="mt-3 grid gap-x-6 border-t border-border pt-3 sm:grid-cols-3">
								{#each SLOTS_BOTTOM as sl (sl)}<ItemSlot slot={sl} item={bySlot[sl]} />{/each}
							</div>
						{:else}
							<Locked what="what they're wearing (probably rags)" />
						{/if}
					</Card.Root>

					<Card.Root class="space-y-4 p-4 text-sm">
						{#if stats}
							{#each statPanel as g (g.h)}
								<div>
									<h3 class="eyebrow mb-1 text-primary">
										{g.h}
									</h3>
									<dl class="space-y-0.5">
										{#each g.rows as [k, v] (k)}
											<div class="flex justify-between">
												<dt class="text-muted-foreground">{k}</dt>
												<dd class="tabular-nums">{v}</dd>
											</div>
										{/each}
									</dl>
								</div>
							{/each}
						{:else}
							<Locked what="their pathetic stats" />
						{/if}
					</Card.Root>
				</Tabs.Content>

				<!-- talents -->
				<Tabs.Content value="talents" class="mt-4 space-y-3">
					{#if talentTrees == null}
						<Locked what="their talent choices (questionable, we assume)" />
					{:else if !talentTrees.some((t) => t.spent)}
						<p class="wow-frame rounded-lg p-8 text-center text-muted-foreground italic">
							No talent points spent. Either under level 10 or saving them for a special occasion.
						</p>
					{:else}
						<p class="text-sm text-muted-foreground">
							Build <span class="font-semibold text-foreground"
								>{s.talentBuild ?? talentTrees.map((t) => t.spent).join('/')}</span
							>
							· mostly <span class="text-primary">{topTree?.name}</span>. Hover a talent for what it
							does. Gold = maxed.
						</p>
						<div class="grid gap-4 lg:grid-cols-3">
							{#each talentTrees as tree (tree.id)}<TalentTree
									{tree}
									top={tree.id === topTree?.id}
								/>{/each}
						</div>
					{/if}
				</Tabs.Content>

				<!-- progress -->
				<Tabs.Content value="progress" class="mt-4 space-y-4">
					{#if c.history}
						<div class="grid gap-4 md:grid-cols-2">
							{#each [{ k: 'level', t: 'Level', col: color }, { k: 'ilvl', t: 'Item level', col: undefined }, { k: 'kills', t: 'Things murdered', col: undefined }, { k: 'deaths', t: 'Deaths (the climb of shame)', col: 'var(--color-destructive)' }] as ch (ch.k)}
								{@const pts = hist(ch.k as HistCol)}
								{#if pts}
									<LineChart title={ch.t} points={pts} color={ch.col} />
								{:else}
									<Card.Root class="p-4">
										<div class="card-title mb-2">{ch.t}</div>
										<Locked what="this chart" />
									</Card.Root>
								{/if}
							{/each}
						</div>
					{:else}
						<Locked what="their progress (or lack thereof)" />
					{/if}

					<div class="grid gap-4 lg:grid-cols-[1fr_340px]">
						<Card.Root class="p-4">
							<h3 class="mb-3 text-sm font-semibold text-primary">Fun Facts Nobody Asked For</h3>
							{#if d?.counters}
								<dl class="grid grid-cols-2 gap-3 sm:grid-cols-3">
									{#each Object.entries(COUNTER_LABELS) as [k, label] (k)}
										{#if (d.counters[k] ?? 0) > 0}
											<div class="rounded-md bg-background/40 p-2">
												<dt class="text-xs text-muted-foreground">{label}</dt>
												<dd class="text-lg font-semibold tabular-nums">{fmt(d.counters[k])}</dd>
											</div>
										{/if}
									{/each}
								</dl>
							{:else}
								<Locked what="the embarrassing numbers" />
							{/if}
						</Card.Root>
						<GossipFeed
							events={feed.data ?? []}
							title="Recent Shenanigans"
							locked={!c.private && !(s && 'lastLogin' in s)}
						/>
					</div>
				</Tabs.Content>

				<!-- professions -->
				<Tabs.Content value="prof" class="mt-4">
					<Card.Root class="p-4">
						{#if professions}
							<div class="grid gap-6 md:grid-cols-2">
								{#each [true, false] as primary (primary)}
									<div>
										<h3 class="eyebrow mb-2 text-primary">
											{primary ? 'Day Jobs' : 'Side Hustles'}
										</h3>
										{#each professions.filter((p) => p.primary === primary) as p (p.name)}
											<div class="mb-3">
												<div class="mb-1 flex justify-between text-sm">
													<span>{p.name}</span><span class="text-muted-foreground tabular-nums"
														>{p.skill} / {p.max}</span
													>
												</div>
												<Progress value={p.skill} max={p.max || 1} />
											</div>
										{:else}
											<p class="text-sm text-muted-foreground italic">
												Unemployed. Lives off vendor trash.
											</p>
										{/each}
									</div>
								{/each}
							</div>
						{:else}
							<Locked what="their career choices" />
						{/if}
					</Card.Root>
				</Tabs.Content>

				<!-- all stats -->
				<Tabs.Content value="all" class="mt-4 space-y-3">
					{#if statGroups}
						<Input
							bind:value={statFilter}
							placeholder="Search stats… (try 'deaths', you know you want to)"
							class="max-w-sm"
						/>
						<div class="columns-1 gap-4 md:columns-2 lg:columns-3">
							{#each statGroups as [cat, rows] (cat)}
								<Card.Root class="mb-4 break-inside-avoid p-3">
									<h3 class="eyebrow mb-1 text-primary">
										{cat}
									</h3>
									{#each rows as r, i (i)}
										<div class="flex justify-between gap-3 text-sm">
											<span class="text-muted-foreground">{r.name}</span><span class="tabular-nums"
												>{fmt(r.value)}</span
											>
										</div>
									{/each}
								</Card.Root>
							{:else}
								<p class="text-sm text-muted-foreground italic">
									Nothing matches. Unlike their gear.
								</p>
							{/each}
						</div>
					{:else}
						<Locked what="every stat ever" />
					{/if}
				</Tabs.Content>
			</Tabs.Root>
		{/if}
	{/if}
</div>
