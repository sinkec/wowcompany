// Skupne animacije (docs/UI-PRAVILNIK.md §8): samo opacity in transform, ≤ 300 ms, ease-out ob vstopu,
// vedno spoštujejo prefers-reduced-motion. Uporaba prek Svelte priključkov: `<div {@attach rise()}>`.
// Kje DA: prihod vsebine strani, odpiranje panelov, štetje KPI ob prvem prikazu. Kje NE: tabele, besedilo.
import { animate, inView } from 'motion';
import type { Attachment } from 'svelte/attachments';

/** Uporabnik ne želi gibanja (sistemska nastavitev). Na strežniku: true (brez animacije). */
export function prefersReducedMotion(): boolean {
	return typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const DURATION = { micro: 0.16, panel: 0.24 } as const;
const EASE_OUT = [0.2, 0.7, 0.2, 1] as const;

/**
 * Prihod bloka, ko pride v vidno polje: rahel fade + 8 px navzgor. `index` zamakne bloke v mreži
 * (stagger 40 ms, največ 6 korakov). Ob reduce-motion samo prikaz brez gibanja. Blok, ki je ob priklopu
 * že na zaslonu (SSR vsebina nad pregibom), ostane pri miru – brez utripa skrij/pokaži ob hidraciji.
 */
export function rise(index = 0): Attachment<HTMLElement> {
	return (el) => {
		if (prefersReducedMotion() || el.getBoundingClientRect().top < innerHeight) return;
		el.style.opacity = '0';
		const stop = inView(
			el,
			() => {
				animate(
					el,
					{ opacity: [0, 1], y: [8, 0] },
					{ duration: DURATION.panel, delay: Math.min(index, 6) * 0.04, ease: EASE_OUT }
				);
			},
			{ amount: 0.1 }
		);
		return () => {
			stop();
			el.style.opacity = '';
		};
	};
}

/** KPI: število prešteje od 0 do vrednosti ob prvem prikazu (≤ 400 ms). `format` oblikuje vmesne vrednosti. */
export function countUp(value: number, format: (n: number) => string): Attachment<HTMLElement> {
	return (el) => {
		if (prefersReducedMotion() || !Number.isFinite(value) || value === 0) {
			el.textContent = format(value);
			return;
		}
		const decimals = Number.isInteger(value) ? 0 : 1;
		const controls = animate(0, value, {
			duration: 0.4,
			ease: EASE_OUT,
			onUpdate: (v) => (el.textContent = format(Number(v.toFixed(decimals))))
		});
		return () => controls.stop();
	};
}
