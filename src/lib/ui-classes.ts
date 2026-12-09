/**
 * Shared form field / card styles (#161).
 * Fields stay square (no radius) so phone / city / text inputs match.
 * Buttons: use `Button` from `@/components/form/button` (#314).
 */
export const formControlClassName =
	'box-border h-12 w-full rounded-none border border-surface-border bg-background px-4 py-0 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]';

export const formCardClassName =
	'w-full max-w-md rounded-2xl border border-surface-border bg-surface p-6 sm:p-8';
