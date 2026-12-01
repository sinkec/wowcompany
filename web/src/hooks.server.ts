import type { Handle } from '@sveltejs/kit/hooks';
import { sequence } from '@sveltejs/kit/hooks';
import { getToken } from '@mmailaender/convex-better-auth-svelte/sveltekit';
import { withServerConvexToken } from 'convex-svelte/sveltekit/server';
import { convexLoadHydration } from 'convex-svelte/sveltekit/server/hydration';

// Token prijave iz piškotkov -> Convex strežniški odjemalec (SSR pozna uporabnika).
const convexAuth: Handle = async ({ event, resolve }) => {
	const token = getToken(event.cookies);
	event.locals.token = token;
	return withServerConvexToken(token, () => resolve(event));
};

// Varnostne glave za vse odgovore (CSP nastavi SvelteKit, glej vite.config.ts; docs/SECURITY.md).
const SECURITY_HEADERS: [string, string][] = [
	// https obvezen: brskalnik 2 leti ne gre več prek http (Vercel http že preusmeri na https)
	['Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload'],
	['X-Content-Type-Options', 'nosniff'],
	['X-Frame-Options', 'DENY'],
	['Referrer-Policy', 'strict-origin-when-cross-origin'],
	['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'],
	['Cross-Origin-Opener-Policy', 'same-origin-allow-popups']
];

const addHeaders = (h: Headers) => {
	for (const [k, v] of SECURITY_HEADERS) if (!h.has(k)) h.set(k, v);
};

const securityHeaders: Handle = async ({ event, resolve }) => {
	const res = await resolve(event);
	try {
		addHeaders(res.headers);
		return res;
	} catch {
		// odgovor, posredovan s fetch() (npr. /api/auth → Convex), ima nespremenljive glave → kopija
		const copy = new Response(res.body, { status: res.status, statusText: res.statusText, headers: new Headers(res.headers) });
		addHeaders(copy.headers);
		return copy;
	}
};

export const handle = sequence(securityHeaders, convexAuth, convexLoadHydration);
