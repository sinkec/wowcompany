// Vse omejitve hitrosti na enem mestu (docs/SECURITY.md §9). Prijateljska skupina: meje so
// široke za normalno rabo in ozke za skripte. Ključ je naprava (Companion) ali uporabnik (spletna stran).
import { HOUR, MINUTE, RateLimiter } from '@convex-dev/rate-limiter';
import { ConvexError } from 'convex/values';
import { components } from '../_generated/api.js';

const LIMITS = {
	// ---- Companion (HTTP, ključ = naprava ali poll skrivnost)
	// Cela platforma: največ 30 novih povezav na uro (prijateljska skupina).
	companionLinkStart: { kind: 'fixed window', rate: 30, period: HOUR },
	// Na povezavo: aplikacija polla vsake ~3 s.
	companionLinkPoll: { kind: 'token bucket', rate: 40, period: MINUTE, capacity: 10 },
	// Na napravo: ~1 run na 2 min v povprečju, do 10 naenkrat (čakalna vrsta po izpadu interneta).
	companionUpload: { kind: 'token bucket', rate: 30, period: HOUR, capacity: 10 },
	// Na napravo: osebni rekordi (aplikacija jih pošlje največ enkrat na minuto, samo ob novem rekordu).
	companionRecords: { kind: 'token bucket', rate: 60, period: HOUR, capacity: 10 },
	// Na napravo: oprema (aplikacija jo pošlje samo ob spremembi).
	companionGear: { kind: 'token bucket', rate: 60, period: HOUR, capacity: 10 },
	// Na napravo: koledar iz igre in diagnostika (samo ob spremembi / enkrat).
	companionCalendar: { kind: 'token bucket', rate: 30, period: HOUR, capacity: 5 },
	companionDiagnostics: { kind: 'token bucket', rate: 10, period: HOUR, capacity: 3 },

	// ---- spletna stran (ključ = uporabnik)
	// Prošnja za junaka kliče Blizzard: malo, a dovolj za tipkarske napake.
	claimSubmit: { kind: 'token bucket', rate: 10, period: HOUR, capacity: 5 },
	// Navadna dejanja člana (RSVP, prošnja za brisanje, profil, odobritev naprave).
	memberAction: { kind: 'token bucket', rate: 60, period: MINUTE, capacity: 20 },

	// ---- varnostni dnevnik: ob poplavi (npr. skripta z napačnimi žetoni) se ne zapiše vse
	securityLog: { kind: 'fixed window', rate: 300, period: HOUR }
} as const;

export const limiter = new RateLimiter(components.rateLimiter, LIMITS);
export type LimitName = keyof typeof LIMITS;

/** Spletna dejanja: preveč naenkrat -> prijazna napaka (ni zapisa, mutacija se razveljavi). */
export async function enforce(
	ctx: Parameters<typeof limiter.limit>[0],
	name: LimitName,
	key: string
) {
	const rl = await limiter.limit(ctx, name, { key });
	if (!rl.ok)
		throw new ConvexError(
			`Easy there, speed demon. Try again in ${Math.ceil((rl.retryAfter ?? 1000) / 1000)} s.`
		);
}
