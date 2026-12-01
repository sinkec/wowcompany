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
const securityHeaders: Handle = async ({ event, resolve }) => {
	const res = await resolve(event);
	const set = (k: string, v: string) => {
		if (!res.headers.has(k)) res.headers.set(k, v);
	};
	// https obvezen: brskalnik 2 leti ne gre več prek http (Vercel http že preusmeri na https)
	set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
	set('X-Content-Type-Options', 'nosniff');
	set('X-Frame-Options', 'DENY');
	set('Referrer-Policy', 'strict-origin-when-cross-origin');
	set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
	set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
	return res;
};

export const handle = sequence(securityHeaders, convexAuth, convexLoadHydration);
