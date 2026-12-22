import type { CommunicationLanguageValue } from "@/lib/communication-languages";
import type { SocialLink } from "@/lib/social-links";
export type SessionDetails = {
  id: string; start: string; end: string; serverNow: string; timeZone: string;
  status: "upcoming" | "ongoing" | "completed" | "cancelled";
  clientName: string | null; masseurName: string | null;
  clientDeleted: boolean; masseurDeleted: boolean; clientId: string | null;
  clientLanguages: CommunicationLanguageValue[]; masseurLanguages: CommunicationLanguageValue[];
  massageType: string | null; servicePlace: string; clientAddress: string | null;
  note: string | null; contact: { phone: string | null; phoneConfirmed: boolean; socialLinks: SocialLink[] } | null;
  cancelDeadline: string | null; cancelledAt: string | null; cancelledBy: "client" | "masseur" | null;
  cancelReason: string | null; cancelReasonText: string | null;
  profileHref: string | null; canCancel: boolean; canReschedule: boolean; canComplain: boolean;
  /** Runs of hours the calendar file would hold (#385); empty when it cannot be exported. */
  calendarRuns: { start: string; end: string }[];
};
