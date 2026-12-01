import { describe, expect, test } from 'bun:test';
import { cleanGear, gearKnows, sessionWithGear, withGameGear } from '../src/convex/lib/gameGear.js';

const NOW = 1_795_700_000_000;
const item = (itemId: number, ilvl: number) => ({
	slot: 'Head',
	slotType: 'HEAD',
	itemId,
	name: `Item ${itemId}`,
	quality: 'RARE',
	ilvl,
	icon: null,
	tooltip: [
		{ text: `Item ${itemId}`, color: null, right: null },
		{ text: 'Binds when equipped', color: null, right: null }
	]
});

describe('cleanGear', () => {
	test('keeps valid slots and items, drops junk', () => {
		const g = cleanGear(
			{
				name: '  Grobos   Stinkfoot ',
				ilvl: 11.75,
				ilvlBest: 12.5,
				at: NOW - 1000,
				items: [
					{ slot: 16, itemId: 2084, ilvl: 33 },
					{ slot: 4, itemId: 6096, ilvl: null },
					{ slot: 99, itemId: 1, ilvl: 1 },
					{ slot: 5, itemId: -3, ilvl: 1 },
					{ slot: 16, itemId: 7, ilvl: 9 },
					{ slot: 1, itemId: 10, ilvl: 5000 }
				]
			},
			NOW
		);
		expect(g).toEqual({
			name: 'Grobos Stinkfoot',
			ilvl: 11.75,
			ilvlBest: 12.5,
			at: NOW - 1000,
			items: [
				{ slot: 1, itemId: 10, ilvl: null },
				{ slot: 4, itemId: 6096, ilvl: null },
				{ slot: 16, itemId: 2084, ilvl: 33 }
			]
		});
	});
	test('nothing worn or no name = nothing', () => {
		expect(cleanGear({ name: 'Grobos', items: [] }, NOW)).toBeNull();
		expect(cleanGear({ items: [{ slot: 1, itemId: 2 }] }, NOW)).toBeNull();
		expect(cleanGear('junk', NOW)).toBeNull();
	});
	test('a time in the future becomes now', () => {
		expect(
			cleanGear({ name: 'Grobos', at: NOW + 86_400_000, items: [{ slot: 1, itemId: 2 }] }, NOW)?.at
		).toBe(NOW);
	});
});

describe('withGameGear', () => {
	const gear = {
		ilvl: 52.6,
		ilvlBest: 54.2,
		at: NOW,
		items: [{ slot: 1, itemId: 22411, ilvl: 63 }]
	};

	test('Blizzard gives no item level: the game fills it in', () => {
		const { summary, details } = withGameGear(
			{ ilvlEquipped: 0, ilvlAverage: 0 },
			{ equipment: [item(22411, 0), item(13177, 0)] },
			gear
		);
		expect(summary).toEqual({ ilvlEquipped: 52, ilvlAverage: 54 });
		const eq = details.equipment as ReturnType<typeof item>[];
		expect(eq[0].ilvl).toBe(63);
		expect(eq[0].tooltip[1]).toEqual({ text: 'Item Level 63', color: '#ffd100', right: null });
		expect(eq[1].ilvl).toBe(0); // the game did not say
	});

	test('the game wins over Blizzard (item level comes from the addon)', () => {
		const r = withGameGear(
			{ ilvlEquipped: 13, ilvlAverage: 13 },
			{ equipment: [item(22411, 20), item(13177, 30)] },
			gear
		);
		expect(r.summary).toEqual({ ilvlEquipped: 52, ilvlAverage: 54 });
		const eq = r.details.equipment as ReturnType<typeof item>[];
		expect(eq[0].ilvl).toBe(63);
		expect(eq[0].tooltip.filter((l) => l.text.startsWith('Item Level'))).toHaveLength(1);
		expect(eq[1].ilvl).toBe(30); // the game said nothing about this one
	});

	test('already the same: the very same objects (no write)', () => {
		const s = { ilvlEquipped: 52, ilvlAverage: 54 };
		const d = { equipment: [item(22411, 63)] };
		const r = withGameGear(s, d, gear);
		expect(r.summary).toBe(s);
		expect(r.details).toBe(d);
	});

	test('no gear from the game: unchanged', () => {
		const s = { ilvlEquipped: 0, ilvlAverage: 0 };
		const d = { equipment: [] };
		expect(withGameGear(s, d, null)).toEqual({ summary: s, details: d });
	});
});

describe('Discord session post with gear from the game', () => {
	const gear = {
		ilvl: 58.4,
		ilvlBest: 59.9,
		at: NOW,
		items: [
			{ slot: 1, itemId: 100, ilvl: 63 },
			{ slot: 2, itemId: 200, ilvl: null }
		]
	};
	test('gearKnows: new items the Companion has not sent yet', () => {
		expect(gearKnows(gear, [100, 200])).toBe(true);
		expect(gearKnows(gear, [100, 300])).toBe(false);
		expect(gearKnows(null, [100])).toBe(false);
	});
	test('sessionWithGear fills the item levels from the game', () => {
		const p = sessionWithGear(
			{
				ilvl: { from: 50, to: 0 },
				ilvlAverage: { from: 55, to: 0 },
				newItems: [
					{ itemId: 100, name: 'Golem Skull Helm', ilvl: 0 },
					{ itemId: 200, name: "Verek's Collar", ilvl: 0 },
					{ name: 'Old event without an id', ilvl: 0 }
				]
			},
			gear
		);
		expect(p.ilvl).toEqual({ from: 50, to: 58 });
		expect(p.ilvlAverage).toEqual({ from: 55, to: 59 });
		expect(p.newItems.map((i) => i.ilvl)).toEqual([63, 0, 0]);
	});
});
