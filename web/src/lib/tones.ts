// Toni (dobro / srednje / slabo) za značke in besedilo – en vir za RunCard, RunRow, stran runa, varnostni
// dnevnik … Samo semantični tokeni (docs/UI-PRAVILNIK.md §4).
export type Tone = 'good' | 'mid' | 'bad' | 'warn' | 'info' | 'muted';

export const TONE_TEXT: Record<Tone, string> = {
	good: 'text-success',
	mid: 'text-primary',
	bad: 'text-danger-text',
	warn: 'text-warning',
	info: 'text-info',
	muted: 'text-muted-foreground'
};

export const TONE_BADGE: Record<Tone, string> = {
	good: 'border-success/50 bg-success/15 text-success',
	mid: 'border-primary/50 bg-primary/15 text-primary',
	bad: 'border-destructive/50 bg-destructive/15 text-danger-text',
	warn: 'border-warning/50 bg-warning/15 text-warning',
	info: 'border-info/50 bg-info/15 text-info',
	muted: 'border-border bg-muted/40 text-muted-foreground'
};

/** Polnilo za vrstice (črte metra, deleži). */
export const TONE_FILL: Record<Tone, string> = {
	good: 'bg-success/80',
	mid: 'bg-primary/80',
	bad: 'bg-destructive/70',
	warn: 'bg-warning/80',
	info: 'bg-info/80',
	muted: 'bg-muted-foreground/50'
};
