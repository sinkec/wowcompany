// Poller: 1 cron -> 1 akcija, ki v zanki obdela vse igralce (nikoli funkcija na igralca).
// Večina zahtev vrne 304 (If-Modified-Since), zato je akcija kratka in poceni.
import { v } from 'convex/values';
import { internal } from './_generated/api.js';
import { internalAction, internalMutation, internalQuery, type MutationCtx } from './_generated/server.js';
import { classSpecs, get, getCharacterParts, itemIcon, mapLimit, profileNs, talentInfo, useRegion, type RawCharacter } from './lib/blizzard.js';
import { itemIds, normalize, talentRefs, type Item } from './lib/normalize.js';
import { getSettings } from './lib/settings.js';
import { sameFields } from './lib/same.js';
import { gearKnows, withGameGear } from './lib/gameGear.js';

/** Kako dolgo objava seje čaka, da Companion pošlje opremo iz igre (item level je samo iz igre). */
const GEAR_WAIT_MS = 10 * 60_000;
import { detailFields, summaryFields } from './schema.js';
import type { Id } from './_generated/dataModel.js';

type PollEntry = { playerId: Id<'players'>; slug: string; lastModified?: string; lastLogin?: number };
type PollStateResult = { paused: boolean; intervalSec: number; entries: PollEntry[] };
type RunResult =
	| { skipped: true }
	| { checked: number; changed: number; notModified: number; notFound: number; failed: number };

const CONCURRENCY = 10;
const SUMMARY_KEYS = Object.keys(summaryFields);
const DETAIL_KEYS = Object.keys(detailFields);

/** Samo števci, ki so v tej seji zrasli. */
function counterDeltas(prev?: Record<string, number>, next?: Record<string, number>) {
	const out: Record<string, number> = {};
	for (const [k, v] of Object.entries(next ?? {})) {
		const d = v - (prev?.[k] ?? 0);
		if (d > 0) out[k] = d;
	}
	return out;
}

/** Poklici, ki so v tej seji napredovali. */
function professionUps(prev: unknown, next: unknown) {
	type P = { name: string; skill: number; max: number };
	const before = new Map(((prev ?? []) as P[]).map((p) => [p.name, p.skill]));
	return ((next ?? []) as P[])
		.filter((p) => p.skill > (before.get(p.name) ?? 0))
		.map((p) => ({ name: p.name, from: before.get(p.name) ?? 0, to: p.skill, max: p.max }));
}

/** En majhen dokument + nastavitve: edino, kar cron prebere vsako minuto. */
export const state = internalQuery({
	args: {},
	handler: async (ctx): Promise<PollStateResult> => {
		const settings = await getSettings(ctx);
		const ps = await ctx.db
			.query('pollState')
			.withIndex('by_key', (q) => q.eq('key', 'main'))
			.unique();
		return { paused: settings.paused, intervalSec: settings.pollIntervalSec, entries: ps?.entries ?? [] };
	}
});

/** Ko veriga velja za mrtvo: naslednji zagon zamuja več kot toliko (deploy, napaka, pavza). */
const CHAIN_GRACE_MS = 5 * 60_000;

/**
 * Zažene novo verigo pollerja (stara z drugim žetonom ob naslednjem zagonu sama odneha).
 * `restart` = tudi če trenutna veriga še teče (npr. nov interval). Pri pavzi verigo ustavi.
 */
export async function ensurePollChain(ctx: MutationCtx, restart = false) {
	const settings = await getSettings(ctx);
	const chain = await ctx.db
		.query('pollChain')
		.withIndex('by_key', (q) => q.eq('key', 'main'))
		.unique();
	const now = Date.now();
	if (settings.paused) {
		if (chain?.token) await ctx.db.patch(chain._id, { token: '', nextAt: 0 });
		return 'paused' as const;
	}
	const alive = !!chain?.token && chain.nextAt > now - CHAIN_GRACE_MS;
	if (alive && !restart) return 'running' as const;
	const token = `${now}-${Math.random().toString(36).slice(2)}`;
	if (chain) await ctx.db.patch(chain._id, { token, nextAt: now });
	else await ctx.db.insert('pollChain', { key: 'main', token, nextAt: now });
	await ctx.scheduler.runAfter(0, internal.poll.run, { token });
	return 'started' as const;
}

/** Cron vsakih 15 min: veriga teče? (berejo se samo settings + majhen pollChain) */
export const watchdog = internalMutation({
	args: {},
	handler: async (ctx) => ensurePollChain(ctx)
});

/**
 * Začetek zagona v verigi: preveri žeton, TAKOJ načrtuje naslednji zagon (veriga preživi napako v tem)
 * in vrne vnose. Nadomešča poll.state za zagone iz verige (2 klica na zagon, kot prej s cronom).
 */
export const begin = internalMutation({
	args: { token: v.string() },
	handler: async (ctx, { token }): Promise<PollEntry[] | null> => {
		const settings = await getSettings(ctx);
		const chain = await ctx.db
			.query('pollChain')
			.withIndex('by_key', (q) => q.eq('key', 'main'))
			.unique();
		if (!chain || chain.token !== token) return null; // stara veriga
		if (settings.paused) {
			await ctx.db.patch(chain._id, { token: '', nextAt: 0 });
			return null;
		}
		const intervalMs = Math.max(60, settings.pollIntervalSec) * 1000;
		const next = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
		await ctx.db.patch(chain._id, { token: next, nextAt: Date.now() + intervalMs });
		await ctx.scheduler.runAfter(intervalMs, internal.poll.run, { token: next });
		const ps = await ctx.db
			.query('pollState')
			.withIndex('by_key', (q) => q.eq('key', 'main'))
			.unique();
		return ps?.entries ?? [];
	}
});

export const cachedIcons = internalQuery({
	args: { ids: v.array(v.number()) },
	handler: async (ctx, { ids }) => {
		const out: { itemId: number; url: string | null }[] = [];
		for (const itemId of ids) {
			const doc = await ctx.db
				.query('itemIcons')
				.withIndex('by_item', (q) => q.eq('itemId', itemId))
				.unique();
			if (doc) out.push({ itemId, url: doc.url });
		}
		return out;
	}
});

type TalentRow = { talentId: number; maxRank: number; icon: string | null };
type SpecRow = { classId: number; specs: { id: number; name: string }[] };

export const cachedTalents = internalQuery({
	args: { talentIds: v.array(v.number()), classIds: v.array(v.number()) },
	handler: async (ctx, { talentIds, classIds }): Promise<{ talents: TalentRow[]; specs: SpecRow[] }> => {
		const talents: TalentRow[] = [];
		for (const talentId of talentIds) {
			const d = await ctx.db
				.query('talentInfo')
				.withIndex('by_talent', (q) => q.eq('talentId', talentId))
				.unique();
			if (d) talents.push({ talentId, maxRank: d.maxRank, icon: d.icon });
		}
		const specs: SpecRow[] = [];
		for (const classId of classIds) {
			const d = await ctx.db
				.query('classSpecs')
				.withIndex('by_class', (q) => q.eq('classId', classId))
				.unique();
			if (d) specs.push({ classId, specs: d.specs });
		}
		return { talents, specs };
	}
});

export const run = internalAction({
	// token = zagon iz verige (poll.begin); force = ročno (CLI, nov igralec) mimo pavze in verige
	args: { force: v.optional(v.boolean()), token: v.optional(v.string()) },
	handler: async (ctx, { force, token }): Promise<RunResult> => {
		useRegion((await ctx.runQuery(internal.realms.current, {}))?.region);
		let entries: PollEntry[];
		if (token) {
			const e: PollEntry[] | null = await ctx.runMutation(internal.poll.begin, { token });
			if (!e) return { skipped: true };
			entries = e;
		} else {
			const st: PollStateResult = await ctx.runQuery(internal.poll.state, {});
			if (st.paused && !force) return { skipped: true };
			entries = st.entries;
		}
		if (entries.length === 0) return { skipped: true };
		const st = { entries };

		type Hit = { playerId: Id<'players'>; slug: string; raw: RawCharacter; lastModified?: string };
		const hits: Hit[] = [];
		let notModified = 0;
		let notFound = 0;
		let failed = 0;

		await mapLimit(st.entries, CONCURRENCY, async (e: PollEntry) => {
			try {
				const r = await get(['profile', 'wow', 'character', e.slug], profileNs(), e.lastModified);
				if (r.status === 304) return notModified++;
				if (r.status === 404) return notFound++;
				const raw = await getCharacterParts(e.slug, r.body);
				hits.push({ playerId: e.playerId, slug: e.slug, raw, lastModified: r.lastModified });
			} catch (err) {
				failed++;
				console.warn(`poll ${e.slug}:`, err);
			}
		});

		if (hits.length === 0) return { checked: st.entries.length, changed: 0, notModified, notFound, failed };

		// ikone: najprej predpomnilnik, manjkajoče od Blizzarda (samo enkrat na predmet za vedno)
		const ids = [...new Set(hits.flatMap((h) => itemIds(h.raw)))];
		const icons = new Map<number, string | null>();
		const cached: { itemId: number; url: string | null }[] = await ctx.runQuery(internal.poll.cachedIcons, { ids });
		for (const c of cached) icons.set(c.itemId, c.url);
		const missing = ids.filter((id) => !icons.has(id));
		const newIcons: { itemId: number; url: string | null }[] = [];
		await mapLimit(missing, CONCURRENCY, async (itemId) => {
			try {
				const url = await itemIcon(itemId);
				icons.set(itemId, url);
				newIcons.push({ itemId, url });
			} catch {
				/* poskusi ob naslednji spremembi */
			}
		});

		// talenti: največji rang + ikona (enkrat na talent) in drevesa razreda (enkrat na razred)
		const refs = new Map(hits.flatMap((h) => talentRefs(h.raw)).map((r) => [r.talentId, r.spellId]));
		const classIds = [...new Set(hits.map((h) => Number(h.raw.profile?.character_class?.id ?? 0)).filter(Boolean))];
		const tc = await ctx.runQuery(internal.poll.cachedTalents, { talentIds: [...refs.keys()], classIds });
		const tInfo = new Map(tc.talents.map((t) => [t.talentId, { maxRank: t.maxRank, icon: t.icon }]));
		const specsByClass = new Map(tc.specs.map((x) => [x.classId, x.specs]));
		const newTalents: TalentRow[] = [];
		await mapLimit([...refs].filter(([id]) => !tInfo.has(id)), CONCURRENCY, async ([talentId, spellId]) => {
			try {
				const info = await talentInfo(talentId, spellId);
				tInfo.set(talentId, info);
				newTalents.push({ talentId, ...info });
			} catch {
				/* naslednjič */
			}
		});
		const newSpecs: SpecRow[] = [];
		for (const classId of classIds.filter((c) => !specsByClass.has(c))) {
			const specs = await classSpecs(classId).catch(() => null);
			if (specs?.length) {
				specsByClass.set(classId, specs);
				newSpecs.push({ classId, specs });
			}
		}

		const updates = hits.map((h) => {
			const { summary, details } = normalize(h.slug, h.raw, icons, {
				info: tInfo,
				specs: specsByClass.get(Number(h.raw.profile?.character_class?.id ?? 0)) ?? null
			});
			return { playerId: h.playerId, lastModified: h.lastModified, summary, details };
		});
		await ctx.runMutation(internal.poll.apply, { updates, newIcons, newTalents, newSpecs });
		return { checked: st.entries.length, changed: hits.length, notModified, notFound, failed };
	}
});

/** Ena mutacija na zagon (samo ob spremembah): povzetek, podrobnosti, zgodovina, dogodki, pollState. */
export const apply = internalMutation({
	args: {
		updates: v.array(
			v.object({
				playerId: v.id('players'),
				lastModified: v.optional(v.string()),
				summary: v.object(summaryFields),
				details: v.object(detailFields)
			})
		),
		newIcons: v.array(v.object({ itemId: v.number(), url: v.union(v.string(), v.null()) })),
		newTalents: v.optional(v.array(v.object({ talentId: v.number(), maxRank: v.number(), icon: v.union(v.string(), v.null()) }))),
		newSpecs: v.optional(v.array(v.object({ classId: v.number(), specs: v.array(v.object({ id: v.number(), name: v.string() })) })))
	},
	handler: async (ctx, { updates, newIcons, newTalents = [], newSpecs = [] }) => {
		for (const t of newTalents) {
			const exists = await ctx.db
				.query('talentInfo')
				.withIndex('by_talent', (q) => q.eq('talentId', t.talentId))
				.unique();
			if (!exists) await ctx.db.insert('talentInfo', t);
		}
		for (const c of newSpecs) {
			const exists = await ctx.db
				.query('classSpecs')
				.withIndex('by_class', (q) => q.eq('classId', c.classId))
				.unique();
			if (!exists) await ctx.db.insert('classSpecs', c);
		}
		const now = Date.now();

		for (const icon of newIcons) {
			const exists = await ctx.db
				.query('itemIcons')
				.withIndex('by_item', (q) => q.eq('itemId', icon.itemId))
				.unique();
			if (!exists) await ctx.db.insert('itemIcons', icon);
		}

		const ps = await ctx.db
			.query('pollState')
			.withIndex('by_key', (q) => q.eq('key', 'main'))
			.unique();
		const entries = ps ? [...ps.entries] : [];
		let newEvents = 0;
		let awaitingGear = 0;
		let entriesChanged = false;

		for (const raw of updates) {
			const player = await ctx.db.get(raw.playerId);
			if (!player) continue; // medtem odstranjen
			// Blizzard za Forever ne vrača več item levelov: dopolni jih oprema iz igre (lib/gameGear.ts)
			const gear = await ctx.db
				.query('gameGear')
				.withIndex('by_player', (q) => q.eq('playerId', raw.playerId))
				.unique();
			const u = { ...raw, ...withGameGear(raw.summary, raw.details, gear) };

			const prev = await ctx.db
				.query('summaries')
				.withIndex('by_player', (q) => q.eq('playerId', u.playerId))
				.unique();
			const prevDetails = await ctx.db
				.query('details')
				.withIndex('by_player', (q) => q.eq('playerId', u.playerId))
				.unique();

			// Blizzard včasih zamakne Last-Modified brez novih podatkov: brez spremembe ni zapisa,
			// zato se players.list / players.get pri odprtih straneh ne izvedeta znova.
			// replace (ne patch), da izginulo polje (npr. guild) res izgine.
			if (!sameFields(prev, u.summary, SUMMARY_KEYS)) {
				if (prev) await ctx.db.replace(prev._id, { playerId: u.playerId, ...u.summary, updatedAt: now });
				else await ctx.db.insert('summaries', { playerId: u.playerId, ...u.summary, updatedAt: now });
			}
			if (!sameFields(prevDetails, u.details, DETAIL_KEYS)) {
				if (prevDetails) await ctx.db.replace(prevDetails._id, { playerId: u.playerId, ...u.details, updatedAt: now });
				else await ctx.db.insert('details', { playerId: u.playerId, ...u.details, updatedAt: now });
			}

			// zgodovina samo ob spremembi številk
			const s = u.summary;
			const row = { level: s.level, ilvl: s.ilvlEquipped, kills: s.kills, deaths: s.deaths, quests: s.quests, honorableKills: s.honorableKills };
			const changed =
				!prev ||
				prev.level !== row.level ||
				prev.ilvlEquipped !== row.ilvl ||
				prev.kills !== row.kills ||
				prev.deaths !== row.deaths ||
				prev.quests !== row.quests ||
				prev.honorableKills !== row.honorableKills;
			if (changed) await ctx.db.insert('history', { playerId: u.playerId, at: now, ...row });

			// dogodki (za Discord in feed) – samo, če imamo prejšnje stanje
			if (prev && prev.lastLogin !== s.lastLogin) {
				const prevIds = new Set(((prevDetails?.equipment ?? []) as Item[]).map((i) => i.itemId));
				// item level na Discordu je samo iz igre (addon + Companion), nikoli od Blizzarda
				const newItems = (u.details.equipment as Item[])
					.filter((i) => !prevIds.has(i.itemId))
					.map((i) => ({
						itemId: i.itemId,
						name: i.name,
						quality: i.quality,
						slot: i.slot,
						ilvl: gear ? i.ilvl : 0,
						icon: i.icon
					}));
				// novi predmeti, ki jih Companion še ni poslal: objava počaka na opremo iz igre
				const wait = !!gear && newItems.length > 0 && !gearKnows(gear, newItems.map((i) => i.itemId));
				if (wait) awaitingGear++;
				else newEvents++;
				await ctx.db.insert('events', {
					playerId: u.playerId,
					at: now,
					type: 'session',
					...(wait ? { awaitGearUntil: now + GEAR_WAIT_MS } : {}),
					payload: {
						name: `${s.name} ${s.surname}`.trim(),
						classId: s.classId,
						avatar: s.avatar ?? null,
						level: { from: prev.level, to: s.level },
						ilvl: gear ? { from: prev.ilvlEquipped, to: s.ilvlEquipped } : null,
						kills: s.kills - prev.kills,
						deaths: s.deaths - prev.deaths,
						quests: s.quests - prev.quests,
						honorableKills: s.honorableKills - prev.honorableKills,
						newItems,
						race: s.race,
						className: s.className,
						faction: s.faction,
						guild: s.guild ?? null,
						ilvlAverage: gear ? { from: prev.ilvlAverage, to: s.ilvlAverage } : null,
						achievementPoints: s.achievementPoints - prev.achievementPoints,
						counters: counterDeltas(prev.counters, s.counters),
						professions: professionUps(prevDetails?.professions, u.details.professions),
						...(prev.talentBuild && s.talentBuild && prev.talentBuild !== s.talentBuild
							? { talentBuild: { from: prev.talentBuild, to: s.talentBuild }, talentSpec: s.talentSpec ?? null }
							: {})
					}
				});
			}

			const idx = entries.findIndex((e) => e.playerId === u.playerId);
			if (idx >= 0 && (entries[idx].lastModified !== u.lastModified || entries[idx].lastLogin !== s.lastLogin)) {
				entries[idx] = { ...entries[idx], lastModified: u.lastModified, lastLogin: s.lastLogin };
				entriesChanged = true;
			}
		}

		if (ps && entriesChanged) await ctx.db.patch(ps._id, { entries });
		// novi dogodki -> Discord objava takoj (ločena akcija, ne blokira pollerja)
		if (newEvents) await ctx.scheduler.runAfter(0, internal.discord.postPending, {});
		// če Companion opreme ne pošlje (zaprt, star), se objava vseeno pošlje po čakanju
		if (awaitingGear) await ctx.scheduler.runAfter(GEAR_WAIT_MS + 5_000, internal.discord.postPending, {});
	}
});
