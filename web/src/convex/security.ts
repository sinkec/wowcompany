// Varnostni dnevnik za Guild Mastra (Office → Security) + zapis iz HTTP vstopnih točk + čiščenje.
import { v } from 'convex/values';
import { internalMutation, query } from './_generated/server.js';
import { requireAdmin } from './lib/access.js';
import { KEEP_DAYS, SECURITY_KINDS, logSecurity, type SecurityKind } from './lib/securityLog.js';

const kind = v.union(...SECURITY_KINDS.map((k) => v.literal(k)));

/** Iz HTTP akcij (Companion, Discord): zavrnjena zahteva. */
export const record = internalMutation({
	args: {
		kind,
		where: v.string(),
		detail: v.optional(v.string()),
		deviceId: v.optional(v.string()),
		userId: v.optional(v.string())
	},
	returns: v.null(),
	handler: async (ctx, a) => {
		await logSecurity(ctx, { ...a, kind: a.kind as SecurityKind });
		return null;
	}
});

/** Zadnji vpisi + koliko zavrnjenih v zadnjih 24 urah (opozorilo v Office). */
export const recent = query({
	args: { now: v.number(), kind: v.optional(v.string()) },
	handler: async (ctx, { now, kind: k }) => {
		await requireAdmin(ctx);
		const rows = k
			? await ctx.db
					.query('securityLog')
					.withIndex('by_kind_and_at', (q) => q.eq('kind', k))
					.order('desc')
					.take(100)
			: await ctx.db.query('securityLog').withIndex('by_at').order('desc').take(100);
		const day = await ctx.db
			.query('securityLog')
			.withIndex('by_at', (q) => q.gt('at', now - 86_400_000))
			.take(1000);
		const counts: Record<string, number> = {};
		for (const r of day) counts[r.kind] = (counts[r.kind] ?? 0) + 1;
		return {
			rows: rows.map((r) => ({
				id: r._id,
				at: r.at,
				kind: r.kind,
				where: r.where,
				detail: r.detail,
				userId: r.userId ?? null,
				deviceId: r.deviceId ?? null
			})),
			last24h: counts
		};
	}
});

/** Cron: vpisi starejši od KEEP_DAYS dni (v paketih). */
export const purge = internalMutation({
	args: {},
	returns: v.number(),
	handler: async (ctx) => {
		const old = await ctx.db
			.query('securityLog')
			.withIndex('by_at', (q) => q.lt('at', Date.now() - KEEP_DAYS * 86_400_000))
			.take(500);
		for (const r of old) await ctx.db.delete('securityLog', r._id);
		return old.length;
	}
});
