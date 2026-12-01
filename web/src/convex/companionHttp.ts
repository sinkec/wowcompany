// HTTP vstopne točke za namizno aplikacijo (kličejo se neposredno na *.convex.site, ne prek Vercela).
//   POST /companion/link/start  {deviceName, appVersion?}  -> {code, pollToken, linkUrl, expiresAt}
//   POST /companion/link/poll   {pollToken}                -> {status, token?}
//   POST /companion/runs        Authorization: Bearer <token>, telo = RunSummary (schema 1–3)
//   POST /companion/records     Authorization: Bearer <token>, telo = PersonalUpload (osebni rekordi)
// Žetoni in poll skrivnosti nastanejo tu (akcije smejo uporabljati naključnost) in se v bazo
// zapišejo samo kot SHA-256.
import { ConvexError } from 'convex/values';
import { internal } from './_generated/api.js';
import { httpAction } from './_generated/server.js';
import { makeLinkCode, MAX_BODY_BYTES } from './lib/companion.js';
import { SCHEMA_VERSION, SUPPORTED_SCHEMAS } from './lib/companionSchema.js';

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json', ...extra }
	});

function randomBytes(n: number): Uint8Array {
	const b = new Uint8Array(n);
	crypto.getRandomValues(b);
	return b;
}

function base64url(b: Uint8Array): string {
	let s = '';
	for (const x of b) s += String.fromCharCode(x);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256hex(text: string): Promise<string> {
	const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function rand32(): number {
	return new DataView(randomBytes(4).buffer).getUint32(0);
}

/** Prebere JSON telo z omejitvijo velikosti; vrne `unknown` ali Response z napako. */
async function readJson(req: Request, limit: number): Promise<unknown | Response> {
	const len = Number(req.headers.get('content-length') ?? '0');
	if (len > limit) return json({ error: 'payload too large' }, 413);
	const text = await req.text();
	if (text.length > limit) return json({ error: 'payload too large' }, 413);
	try {
		return JSON.parse(text) as unknown;
	} catch {
		return json({ error: 'invalid JSON' }, 400);
	}
}

const isObj = (x: unknown): x is Record<string, unknown> =>
	typeof x === 'object' && x !== null && !Array.isArray(x);

/** ConvexError iz mutacije -> HTTP odgovor. */
function errorResponse(e: unknown): Response {
	if (e instanceof ConvexError && isObj(e.data)) {
		const { code, message, retryAfter } = e.data as {
			code: string;
			message: string;
			retryAfter: number | null;
		};
		const status =
			{ bad_request: 400, unauthorized: 401, forbidden: 403, rate_limited: 429, retry: 503 }[
				code
			] ?? 500;
		const headers: Record<string, string> = retryAfter
			? { 'Retry-After': String(Math.ceil(retryAfter / 1000)) }
			: {};
		return json({ error: message, code }, status, headers);
	}
	const msg = e instanceof Error ? e.message : String(e);
	if (msg.includes('ArgumentValidationError') || msg.includes('Validator')) {
		return json(
			{ error: 'summary does not match schema', code: 'bad_request', schema: SCHEMA_VERSION },
			400
		);
	}
	console.error('companion http error', msg);
	return json({ error: 'server error' }, 500);
}

type HttpCtx = Parameters<Parameters<typeof httpAction>[0]>[0];
const LOGGED = new Set(['unauthorized', 'forbidden', 'rate_limited', 'bad_request']);

/** Zavrnjena zahteva -> varnostni dnevnik (Office → Security), nato HTTP odgovor. */
async function rejected(ctx: HttpCtx, where: string, e: unknown): Promise<Response> {
	const res = errorResponse(e);
	const data = e instanceof ConvexError && isObj(e.data) ? (e.data as { code?: string; message?: string }) : null;
	const code = data?.code ?? (res.status === 400 ? 'bad_request' : null);
	if (code && LOGGED.has(code))
		await ctx
			.runMutation(internal.security.record, {
				kind: code as 'unauthorized' | 'forbidden' | 'rate_limited' | 'bad_request',
				where,
				detail: data?.message ?? `HTTP ${res.status}`
			})
			.catch(() => null);
	return res;
}

/** Brez žetona ali napačne oblike: zapis + 401. */
async function noToken(ctx: HttpCtx, where: string): Promise<Response> {
	await ctx
		.runMutation(internal.security.record, { kind: 'unauthorized', where, detail: 'missing or malformed device token' })
		.catch(() => null);
	return json({ error: 'missing or malformed device token', code: 'unauthorized' }, 401);
}

export const linkStart = httpAction(async (ctx, req) => {
	const body = await readJson(req, 4096);
	if (body instanceof Response) return body;
	if (!isObj(body) || typeof body.deviceName !== 'string' || body.deviceName.trim().length < 1)
		return json({ error: 'deviceName required' }, 400);
	const appVersion = typeof body.appVersion === 'string' ? body.appVersion : undefined;

	const pollToken = base64url(randomBytes(32));
	const pollHash = await sha256hex(pollToken);
	for (let attempt = 0; attempt < 5; attempt++) {
		const code = makeLinkCode(rand32);
		try {
			const { expiresAt } = await ctx.runMutation(internal.companion.startLink, {
				code,
				pollHash,
				deviceName: body.deviceName.trim(),
				appVersion
			});
			const site = process.env.SITE_URL ?? '';
			return json({
				code,
				pollToken,
				expiresAt,
				linkUrl: `${site}/link?code=${encodeURIComponent(code)}`
			});
		} catch (e) {
			if (e instanceof ConvexError && isObj(e.data) && e.data.code === 'retry') continue;
			return rejected(ctx, 'companion/link/start', e);
		}
	}
	return json({ error: 'could not allocate a code, try again' }, 503);
});

export const linkPoll = httpAction(async (ctx, req) => {
	const body = await readJson(req, 1024);
	if (body instanceof Response) return body;
	if (!isObj(body) || typeof body.pollToken !== 'string' || body.pollToken.length < 20)
		return json({ error: 'pollToken required' }, 400);

	// Žeton pripravimo vnaprej; vrnemo ga samo, če je povezava ravno odobrena.
	const token = `wcc_${base64url(randomBytes(32))}`;
	try {
		const r = await ctx.runMutation(internal.companion.pollLink, {
			pollHash: await sha256hex(body.pollToken),
			tokenHash: await sha256hex(token)
		});
		if (r.status === 'approved') return json({ status: 'approved', token, deviceId: r.deviceId });
		return json(r);
	} catch (e) {
		return rejected(ctx, 'companion/link/poll', e);
	}
});

export const uploadRun = httpAction(async (ctx, req) => {
	const auth = req.headers.get('authorization') ?? '';
	const m = /^Bearer (wcc_[A-Za-z0-9_-]{20,})$/.exec(auth);
	if (!m) return noToken(ctx, 'companion/runs');

	const body = await readJson(req, MAX_BODY_BYTES);
	if (body instanceof Response) return body;
	if (!isObj(body)) return json({ error: 'body must be an object' }, 400);
	if (typeof body.schema !== 'number' || !SUPPORTED_SCHEMAS.includes(body.schema))
		return json(
			{
				error: `unsupported schema ${String(body.schema)}, server speaks ${SCHEMA_VERSION}`,
				code: 'schema'
			},
			400
		);

	try {
		const r = await ctx.runMutation(internal.companion.ingestRun, {
			tokenHash: await sha256hex(m[1]),
			// Obliko preveri validator argumentov (runSummary); napaka -> 400.
			summary: body as never
		});
		const site = process.env.SITE_URL ?? '';
		return json({ ...r, url: `${site}/runs/${r.runId}` }, r.created ? 201 : 200);
	} catch (e) {
		return rejected(ctx, 'companion/runs', e);
	}
});

/** Osebni rekordi iz celega loga (tudi open world). Oblika = validator `personalUpload`. */
export const uploadRecords = httpAction(async (ctx, req) => {
	const auth = req.headers.get('authorization') ?? '';
	const m = /^Bearer (wcc_[A-Za-z0-9_-]{20,})$/.exec(auth);
	if (!m) return noToken(ctx, 'companion/records');

	const body = await readJson(req, 64 * 1024);
	if (body instanceof Response) return body;
	if (!isObj(body)) return json({ error: 'body must be an object' }, 400);
	if (body.schema !== 1)
		return json(
			{ error: `unsupported schema ${String(body.schema)}, server speaks 1`, code: 'schema' },
			400
		);
	try {
		const r = await ctx.runMutation(internal.companion.ingestPersonal, {
			tokenHash: await sha256hex(m[1]),
			upload: body as never
		});
		return json(r, 200);
	} catch (e) {
		return rejected(ctx, 'companion/records', e);
	}
});

/** POST /companion/diagnostics – poročilo addona (opt-in), ki ga pošlje Companion. */
export const uploadDiagnostics = httpAction(async (ctx, req) => {
	const auth = req.headers.get('authorization') ?? '';
	const m = /^Bearer (wcc_[A-Za-z0-9_-]{20,})$/.exec(auth);
	if (!m) return noToken(ctx, 'companion/diagnostics');
	const body = await readJson(req, 128 * 1024);
	if (body instanceof Response) return body;
	if (
		!isObj(body) ||
		typeof body.report !== 'string' ||
		typeof body.at !== 'number' ||
		typeof body.addonVersion !== 'string' ||
		typeof body.appVersion !== 'string'
	)
		return json({ error: 'need report, at, addonVersion, appVersion' }, 400);
	try {
		const r = await ctx.runMutation(internal.diagnostics.ingest, {
			tokenHash: await sha256hex(m[1]),
			addonVersion: body.addonVersion,
			appVersion: body.appVersion,
			at: body.at,
			report: body.report
		});
		return json(r, 200);
	} catch (e) {
		return rejected(ctx, 'companion/diagnostics', e);
	}
});

/** POST /companion/calendar – prazniki iz igre (addon C_Calendar) za okno {from, to}. */
export const uploadCalendar = httpAction(async (ctx, req) => {
	const auth = req.headers.get('authorization') ?? '';
	const m = /^Bearer (wcc_[A-Za-z0-9_-]{20,})$/.exec(auth);
	if (!m) return noToken(ctx, 'companion/calendar');
	const body = await readJson(req, 128 * 1024);
	if (body instanceof Response) return body;
	if (
		!isObj(body) ||
		typeof body.from !== 'number' ||
		typeof body.to !== 'number' ||
		!Array.isArray(body.events)
	)
		return json({ error: 'need from, to, events[]' }, 400);
	const events = (body.events as unknown[])
		.filter(isObj)
		.slice(0, 300)
		.map((e) => ({
			title: String(e.title ?? ''),
			description: String(e.description ?? ''),
			kind: String(e.kind ?? ''),
			startAt: Number(e.startAt),
			endAt: Number(e.endAt)
		}));
	try {
		const r = await ctx.runMutation(internal.calendar.ingestGame, {
			tokenHash: await sha256hex(m[1]),
			from: body.from,
			to: body.to,
			events
		});
		return json(r, 200);
	} catch (e) {
		return rejected(ctx, 'companion/calendar', e);
	}
});

/** POST /companion/gear – oprema z item leveli iz igre (addon GEAR), samo za lastnikove junake. */
export const uploadGear = httpAction(async (ctx, req) => {
	const auth = req.headers.get('authorization') ?? '';
	const m = /^Bearer (wcc_[A-Za-z0-9_-]{20,})$/.exec(auth);
	if (!m) return noToken(ctx, 'companion/gear');
	const body = await readJson(req, 32 * 1024);
	if (body instanceof Response) return body;
	if (!isObj(body) || body.schema !== 1 || !Array.isArray(body.characters))
		return json({ error: 'need schema 1 and characters[]', code: 'schema' }, 400);
	try {
		const r = await ctx.runMutation(internal.companion.ingestGear, {
			tokenHash: await sha256hex(m[1]),
			characters: (body.characters as unknown[]).slice(0, 10)
		});
		return json(r, 200);
	} catch (e) {
		return rejected(ctx, 'companion/gear', e);
	}
});
