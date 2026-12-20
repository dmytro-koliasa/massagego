import type { DashboardTab } from "@/lib/masseur-dashboard-tabs";
import type { CommunicationLanguageValue } from '@/lib/communication-languages';
import type { MassageTypeValue } from '@/lib/massage-types';
import type { ProfessionLabelId } from '@/lib/profession-labels';
import type { ServicePlaceId } from '@/lib/service-places';
import type {
	BookingLeadHours,
	CancelCutoffHours,
} from '@/lib/booking-constants';
import type { ResolvedReminderHours } from '@/lib/booking-reminder';
import type { SocialLink } from '@/lib/social-links';

export type Profile = {
	id: string;
	name: string | null;
	slug: string | null;
	email: string;
	emailVerified?: boolean;
	phone: string | null;
	image: string | null;
	descriptionEn: string | null;
	descriptionUk: string | null;
	massageTypes: MassageTypeValue[];
	yearsOfExperience: number | null;
	acceptsChildren: boolean;
	servicePlaces: ServicePlaceId[];
	homeVisitMinHours?: number;
	homeVisitTravelNoteEn?: string | null;
	homeVisitTravelNoteUk?: string | null;
	professionLabels: ProfessionLabelId[];
	addresses: string[];
	city: string | null;
	cityPlaceId?: string | null;
	cityCountryCode?: string | null;
	cityNameEn?: string | null;
	cityNameUk?: string | null;
	cityLat?: number | null;
	cityLon?: number | null;
	cityLabel?: string | null;
	timezone?: string | null;
	preferredLocale?: string | null;
	bookingLeadHours?: number;
	cancelCutoffHours?: number;
	reminderHours?: number | null;
	communicationLanguages?: CommunicationLanguageValue[];
	socialLinks?: SocialLink[];
};

export type DashboardViewProps = {
	profile: Profile;
	initialTab: DashboardTab;
};

export type BookingRulesState = {
	bookingLeadHours: BookingLeadHours;
	cancelCutoffHours: CancelCutoffHours;
	reminderHours: ResolvedReminderHours;
};