import { describe, expect, it } from 'vitest';
import { updateAvailabilityDraft } from '@/components/masseur-availability-calendar/draft-changes';

const changes = (count: number) => new Map(Array.from({ length: count }, (_, i) => [`hour-${i}`, true]));

describe('availability draft limit', () => {
  it('accepts 252 changes and rejects a whole edit that would exceed it', () => {
    const draft = changes(251);
    expect(updateAvailabilityDraft(draft, [{ start: 'extra', active: true }], new Set(), false)?.size).toBe(252);
    expect(updateAvailabilityDraft(draft, [{ start: 'extra', active: true }, { start: 'other', active: true }], new Set(), false)).toBeNull();
    expect(draft.size).toBe(251);
  });

  it('removes a reverted hour and lets oversized restored drafts shrink', () => {
    const draft = changes(253);
    const next = updateAvailabilityDraft(draft, [{ start: 'hour-0', active: false }], new Set(), false);
    expect(next?.size).toBe(252);
    expect(next?.has('hour-0')).toBe(false);
    expect(updateAvailabilityDraft(draft, [{ start: 'extra', active: true }], new Set(), false)).toBeNull();
  });

  it('keeps an edit that reverts the old server state while a save is in flight', () => {
    const next = updateAvailabilityDraft(new Map([['hour-0', true]]), [{ start: 'hour-0', active: false }], new Set(), true);
    expect(next?.get('hour-0')).toBe(false);
  });
});
