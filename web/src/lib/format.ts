// Formatiranje števil na enem mestu (docs/UI-PRAVILNIK.md §1). Angleški zapis, ker je UI v angleščini
// (§0): 1,234 · 12.5% · 3:05. Datumi in ure so v lib/datetime.svelte.ts (uporabnikove nastavitve časa).
// Brez Svelte runes: uporabljajo ga tudi bun testi in Convex-neodvisne knjižnice.

const nf = new Intl.NumberFormat('en-US');

/** Celo število z ločili tisočic; `digits` > 0 = fiksno število decimalk. Prazno = »–«. */
export const fmt = (n: number | null | undefined, digits = 0) =>
	n == null
		? '–'
		: digits
			? n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })
			: nf.format(Math.round(n));

/** Zaokroženo število (meter, vsote); prazno = »—«. */
export const fmtNum = (n: number | null | undefined) =>
	n == null ? '—' : nf.format(Math.round(n));

/** Na sekundo: velike vrednosti cele, majhne z eno decimalko. */
export const fmtRate = (n: number | null | undefined) =>
	n == null ? '—' : n >= 100 ? nf.format(Math.round(n)) : n.toFixed(1);

/** Odstotek iz deleža 0–1 ali iz odstotka (`ratio: false`). */
export const fmtPct = (n: number | null | undefined, digits = 0, ratio = true) =>
	n == null ? '—' : `${(ratio ? n * 100 : n).toFixed(digits)}%`;

/** Trajanje v ms → "m:ss" ali "h:mm:ss". */
export function fmtDuration(ms: number): string {
	const s = Math.max(0, Math.round(ms / 1000));
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const sec = String(s % 60).padStart(2, '0');
	return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Bakreniki → "1g 2s 3c" (brez ničel). */
export function fmtMoney(copper: number): string {
	const c = Math.round(copper);
	const g = Math.floor(c / 10_000);
	const s = Math.floor((c % 10_000) / 100);
	const r = c % 100;
	return [g ? `${g}g` : '', s ? `${s}s` : '', r || (!g && !s) ? `${r}c` : '']
		.filter(Boolean)
		.join(' ');
}
