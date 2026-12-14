import type { CommunicationLanguageValue } from '@/lib/communication-languages';
import type { HomeVisitMinHours } from '@/lib/home-visit-rules';
import type { MassageTypeValue } from '@/lib/massage-types';
import type { ServicePlaceId } from '@/lib/service-places';
import type { SocialLink } from '@/lib/social-links';

export type AvailabilityCalendarHandle = {
	save: () => Promise<boolean>;
	snapshot: () => { start: string; active: boolean }[];
	acknowledge: (changes: { start: string; active: boolean }[]) => Promise<void>;
	restore: (changes: { start: string; active: boolean }[]) => void;
	discardChange: (start: string) => void;
	reload: () => Promise<void>;
	/** Deep-link helper: goto week, open details if present, pulse. */
	focusSlot: (slotIso: string) => Promise<'found' | 'missing' | 'invalid'>;
};

export type SlotStatus = 'available' | 'booked';

export type LastCancellation = {
	reason: string;
	reasonText: string | null;
	cancelledAt: string;
};

export type AvailabilitySlot = {
	id: string;
	start: string;
	end: string;
	status: SlotStatus;
	clientName?: string | null;
	clientPhone?: string | null;
	clientPhoneConfirmed?: boolean;
	massageType?: string | null;
	servicePlace?: string | null;
	clientAddress?: string | null;
	note?: string | null;
	clientLanguages?: CommunicationLanguageValue[];
	clientSocialLinks?: SocialLink[];
	bookingId?: string | null;
	clientUserId?: string | null;
	lastCancellation?: LastCancellation | null;
};

export type SlotActionState = {
	startIso: string;
	mode: 'choose' | 'book' | 'booked';
	clientName?: string | null;
	clientPhone?: string | null;
	clientPhoneConfirmed?: boolean;
	massageType?: string | null;
	servicePlace?: string | null;
	clientAddress?: string | null;
	note?: string | null;
	clientLanguages?: CommunicationLanguageValue[];
	clientSocialLinks?: SocialLink[];
	bookingId?: string | null;
	clientUserId?: string | null;
	lastCancellation?: LastCancellation | null;
};

export type AvailabilityCalendarProps = {
	onDraftChange?: (changes: { start: string; active: boolean }[]) => void;
	savingDashboard?: boolean;
	hasUnsavedDashboardChanges?: () => boolean;
	massageTypes?: MassageTypeValue[];
	servicePlaces?: ServicePlaceId[];
	homeVisitMinHours?: HomeVisitMinHours;
	homeVisitTravelNoteEn?: string | null;
	homeVisitTravelNoteUk?: string | null;
};
