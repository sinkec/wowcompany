// Žeton naprave (Companion) -> naprava člana. Enako preverjanje za vse Companion vstopne točke:
// znan žeton, ni preklican, lastnik je še član. Napaka ima obliko, ki jo companionHttp pretvori v HTTP status.
import { ConvexError } from 'convex/values';
import type { QueryCtx } from '../_generated/server.js';

export type DeviceFailCode = 'bad_request' | 'unauthorized' | 'forbidden' | 'rate_limited' | 'retry';

export function deviceFail(code: DeviceFailCode, message: string, retryAfter?: number): never {
	throw new ConvexError({ code, message, retryAfter: retryAfter ?? null });
}

export async function memberDevice(ctx: QueryCtx, tokenHash: string) {
	const device = await ctx.db
		.query('devices')
		.withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
		.unique();
	if (!device) return deviceFail('unauthorized', 'Unknown device. Link the app again.');
	if (device.revokedAt) return deviceFail('forbidden', 'This device was revoked.');
	const role = await ctx.db
		.query('roles')
		.withIndex('by_user', (q) => q.eq('userId', device.userId))
		.unique();
	if (role?.role !== 'admin' && role?.role !== 'member') return deviceFail('forbidden', 'Members only.');
	return device;
}
