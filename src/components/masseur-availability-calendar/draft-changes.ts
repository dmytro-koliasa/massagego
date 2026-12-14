import { MAX_AVAILABILITY_CHANGES_PER_REQUEST } from '@/lib/booking-constants';

/** Apply a whole edit or leave the draft unchanged when it would exceed the limit. */
export function updateAvailabilityDraft(
	current: Map<string, boolean>,
	edits: Iterable<{ start: string; active: boolean }>,
	serverStarts: ReadonlySet<string>,
	keepReverted: boolean,
): Map<string, boolean> | null {
	const next = new Map(current);
	for (const { start, active } of edits) {
		if (!keepReverted && active === serverStarts.has(start)) next.delete(start);
		else next.set(start, active);
	}
	return next.size > MAX_AVAILABILITY_CHANGES_PER_REQUEST && next.size > current.size
		? null
		: next;
}
