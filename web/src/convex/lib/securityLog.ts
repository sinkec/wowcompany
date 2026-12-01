// Varnostni dnevnik (docs/SECURITY.md §7): zavrnjene zahteve Companiona in Discorda + revizijska
// sled admin dejanj. Guild Master ga vidi v Office → Security. Vpisi starejši od 30 dni se pobrišejo.
// Brez skrivnosti: nikoli žeton, ključ ali celo telo zahteve – samo vrsta, kje, kdo (če je znan) in kratek opis.
import type { MutationCtx } from '../_generated/server.js';
import { limiter } from './rateLimit.js';

export const SECURITY_KINDS = [
	// zavrnjeno (kdo trka na vrata)
	'unauthorized', // neznan ali preklican žeton naprave
	'forbidden', // naprava ne-člana
	'rate_limited', // preveč zahtev
	'bad_request', // nesmiselni podatki (skripta, stara aplikacija)
	'bad_signature', // Discord podpis ne drži ali je prestar
	// revizija (kdo je kaj spremenil)
	'admin'
] as const;
export type SecurityKind = (typeof SECURITY_KINDS)[number];

export const KEEP_DAYS = 30;
const MAX_DETAIL = 300;

export type SecurityEntry = {
	kind: SecurityKind;
	/** kje: npr. 'companion/runs', 'discord', 'claims.decide' */
	where: string;
	detail?: string;
	userId?: string | null;
	deviceId?: string | null;
};

/** Zapiše vnos. Ob poplavi (več kot 300 na uro) se tiho preskoči, da napad ne napolni baze. */
export async function logSecurity(ctx: MutationCtx, e: SecurityEntry) {
	const rl = await limiter.limit(ctx, 'securityLog');
	if (!rl.ok) return false;
	await ctx.db.insert('securityLog', {
		at: Date.now(),
		kind: e.kind,
		where: e.where.slice(0, 60),
		detail: (e.detail ?? '').replace(/\s+/g, ' ').slice(0, MAX_DETAIL),
		userId: e.userId ?? undefined,
		deviceId: e.deviceId ?? undefined
	});
	return true;
}

/** Revizija: kdo (admin) je kaj spremenil. Zapis se razveljavi skupaj z mutacijo, če ta pade. */
export const audit = (ctx: MutationCtx, admin: { user: { _id: string } }, where: string, detail: string) =>
	logSecurity(ctx, { kind: 'admin', where, detail, userId: admin.user._id });
