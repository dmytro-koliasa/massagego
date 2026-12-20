'use client';

import type { CommunicationLanguageValue } from '@/lib/communication-languages';
import { initialsFromName } from '@/lib/initials';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'sonner';
import type { Country } from 'react-phone-number-input/max';
import { Button } from '@/components/form/button';
import { CheckIcon } from '@/components/icons/check-icon';
import { useLanguage } from '@/components/language-provider';
import {
	getMassageTypeLabel,
	hasSameMassageTypeLabel,
	makeCustomMassageType,
	MASSAGE_TYPE_IDS,
	type MassageTypeValue,
} from '@/lib/massage-types';
import {
	MasseurAvailabilityCalendar,
	type AvailabilityCalendarHandle,
} from '@/components/masseur-availability-calendar';
import { AccountAccessSection } from '@/components/account-access-section';
import { MyComplaintsSection } from '@/components/my-complaints-section';
import { DeleteAccountSection } from '@/components/delete-account-section';
import { MasseurGallery } from '@/components/masseur-gallery';
import { MasseurBulkCancel } from '@/components/masseur-bulk-cancel';
import { MasseurTimeOffSection } from '@/components/masseur-time-off-section';
import { MasseurRecentCancellations } from '@/components/masseur-recent-cancellations';
import { MasseurSlotDeepLink } from '@/components/masseur-slot-deep-link';
import { NotificationNavLink } from '@/components/notification-nav-link';
import { MasseurTodaySection, SCHEDULE_CHANGED_EVENT } from '@/components/masseur-today-section';
import {
	DEFAULT_MASSEUR_TIME_ZONE,
	MAX_AVAILABILITY_CHANGES_PER_REQUEST,
	type BookingLeadHours,
	type CancelCutoffHours,
} from '@/lib/booking-constants';
import { resolveBookingSettings } from '@/lib/booking-settings';
import type { ResolvedReminderHours } from '@/lib/booking-reminder';
import type { CanonicalCity } from '@/lib/city';
import {
	parseHomeVisitMinHours,
	type HomeVisitMinHours,
} from '@/lib/home-visit-rules';
import { deviceTimeZone } from '@/lib/timezone';
import { resolveTimeZone } from '@/lib/masseur-time';
import { EmailVerificationBanner } from '@/components/email-verification-banner';
import { checkDashboardSave, type DashboardSaveSnapshot } from '@/lib/masseur-save-check';
import { masseurProfileSchema, zodErrorCode } from '@/lib/validation';
import type { ProfessionLabelId } from '@/lib/profession-labels';
import {
	MAX_ADDRESSES,
	placesRequireAddress,
	type ServicePlaceId,
} from '@/lib/service-places';
import { cityFromProfile, cityLabelFromProfile, mapPhotoError } from './helpers';
import type { DashboardViewProps, Profile } from './types';
import type { SocialLink } from '@/lib/social-links';
import { ProfileGeneralSection } from './profile-general-section';
import { ProfileSocialSection } from './profile-social-section';
import { ProfileServicesSection } from './profile-services-section';
import { ProfileAddressSection } from './profile-address-section';
import { BookingRulesSection } from './booking-rules-section';
import { PublicProfileSection } from './public-profile-section';
import { ProfileReviewsSection } from './profile-reviews-section';
import { mainContentProps } from '@/lib/main-content';
import type { DashboardTab } from '@/lib/masseur-dashboard-tabs';
import { DashboardAddressSync, DashboardTabList, useDashboardTab } from './dashboard-tabs';

function yearsPayload(raw: string): number | null {
	const trimmed = raw.trim();
	if (!trimmed) return null;
	return Number(trimmed);
}

export function DashboardView({ profile, initialTab }: DashboardViewProps) {
	const { t, locale } = useLanguage();
	const { update: updateSession } = useSession();
	const availabilityRef = useRef<AvailabilityCalendarHandle>(null);
	const { tab, selectTab, syncFromAddress } = useDashboardTab(initialTab);
	const initialSettings = resolveBookingSettings(profile);
	const initialCity = cityFromProfile(profile);
	const initialCityLabel = cityLabelFromProfile(profile, locale);
	const [name, setName] = useState(profile.name ?? '');
	const [descriptionEn, setDescriptionEn] = useState(profile.descriptionEn ?? '');
	const [descriptionUk, setDescriptionUk] = useState(profile.descriptionUk ?? '');
	const [massageTypes, setMassageTypes] = useState<MassageTypeValue[]>(profile.massageTypes);
	// Manual bookings use the persisted services, not edits still in the form.
	const [savedProfile, setSavedProfile] = useState(profile);
	const [yearsOfExperience, setYearsOfExperience] = useState(
		profile.yearsOfExperience == null ? '' : String(profile.yearsOfExperience),
	);
	const [acceptsChildren, setAcceptsChildren] = useState(profile.acceptsChildren);
	const [communicationLanguages, setCommunicationLanguages] = useState<
		CommunicationLanguageValue[]
	>(profile.communicationLanguages ?? []);
	const [socialLinks, setSocialLinks] = useState<SocialLink[]>(
		profile.socialLinks ?? [],
	);
	const [professionLabels, setProfessionLabels] = useState<ProfessionLabelId[]>(
		profile.professionLabels,
	);
	const [customMassageType, setCustomMassageType] = useState('');
	const [city, setCity] = useState(initialCityLabel);
	const [selectedCity, setSelectedCity] = useState<CanonicalCity | null>(initialCity);
	const [addresses, setAddresses] = useState(
		profile.addresses.length > 0 ? profile.addresses : [''],
	);
	const [servicePlaces, setServicePlaces] = useState<ServicePlaceId[]>(
		profile.servicePlaces,
	);
	const [homeVisitMinHours, setHomeVisitMinHours] = useState<HomeVisitMinHours>(
		parseHomeVisitMinHours(profile.homeVisitMinHours),
	);
	const [homeVisitTravelNoteEn, setHomeVisitTravelNoteEn] = useState(
		profile.homeVisitTravelNoteEn ?? '',
	);
	const [homeVisitTravelNoteUk, setHomeVisitTravelNoteUk] = useState(
		profile.homeVisitTravelNoteUk ?? '',
	);
	const [phone, setPhone] = useState<string | undefined>(profile.phone ?? undefined);
	const [phoneCountry, setPhoneCountry] = useState<Country>('UA');
	const [timezone, setTimezone] = useState(
		profile.timezone?.trim() || DEFAULT_MASSEUR_TIME_ZONE,
	);
	const [image, setImage] = useState(profile.image);
	const [visibilityReload, setVisibilityReload] = useState(0);
	const emailVerified = Boolean(profile.emailVerified);
	const [bookingLeadHours, setBookingLeadHours] = useState<BookingLeadHours>(
		initialSettings.bookingLeadHours,
	);
	const [cancelCutoffHours, setCancelCutoffHours] = useState<CancelCutoffHours>(
		initialSettings.cancelCutoffHours,
	);
	const [reminderHours, setReminderHours] = useState<ResolvedReminderHours>(
		initialSettings.reminderHours,
	);
	const [descriptionLocale, setDescriptionLocale] = useState<'en' | 'uk'>('uk');
	const [pending, setPending] = useState(false);
	const [photoPending, setPhotoPending] = useState(false);
	const [photoModalOpen, setPhotoModalOpen] = useState(false);
	const [scheduleDraft, setScheduleDraft] = useState<{ start: string; active: boolean }[]>([]);
	const onScheduleDraftChange = useCallback((changes: { start: string; active: boolean }[]) => {
		setScheduleDraft(changes);
	}, []);
	const draftKey = `masseur-dashboard-draft:${profile.id}`;
	const draft = {
		name, descriptionEn, descriptionUk, massageTypes, yearsOfExperience,
		acceptsChildren, communicationLanguages, socialLinks, professionLabels,
		customMassageType, city, selectedCity, addresses, servicePlaces,
		homeVisitMinHours, homeVisitTravelNoteEn, homeVisitTravelNoteUk,
		phone, phoneCountry, timezone, bookingLeadHours, cancelCutoffHours, reminderHours,
	};
	const draftJson = JSON.stringify(draft);
	const baselineRef = useRef(draftJson);
	// Same value as the ref, for rendering.
	const [baseline, setBaseline] = useState(draftJson);
	const latestDraftRef = useRef(draftJson);
	useEffect(() => {
		latestDraftRef.current = draftJson;
	}, [draftJson]);
	const [storedDraft, setStoredDraft] = useState<string | null>(null);
	const [unknownSave, setUnknownSave] = useState<{ snapshot: DashboardSaveSnapshot; draftJson: string } | null>(null);
	const operationRef = useRef<{ snapshot: DashboardSaveSnapshot; draftJson: string } | null>(null);
	const [checkingSave, setCheckingSave] = useState(false);
	const saveInFlightRef = useRef(false);
	const checkInFlightRef = useRef(false);
	const [saveCheckInconclusive, setSaveCheckInconclusive] = useState(false);
	const [conflictStart, setConflictStart] = useState<string | null>(null);
	const [draftStorageError, setDraftStorageError] = useState(false);
	const [draftReady, setDraftReady] = useState(false);
	useEffect(() => {
		const timer = window.setTimeout(() => {
			try {
				setStoredDraft(localStorage.getItem(draftKey));
			} catch {
				setDraftStorageError(true);
			}
			setDraftReady(true);
		}, 0);
		return () => window.clearTimeout(timer);
	}, [draftKey]);
	useEffect(() => {
		if (!draftReady || storedDraft) return;
		try {
			if (draftJson !== baselineRef.current || scheduleDraft.length || operationRef.current) {
				localStorage.setItem(draftKey, JSON.stringify({
					draft: JSON.parse(draftJson), changes: scheduleDraft, operation: operationRef.current,
				}));
			} else {
				localStorage.removeItem(draftKey);
			}
		} catch {
			toast.error(t.profileDraftStorageError);
		}
	}, [draftReady, storedDraft, draftJson, scheduleDraft, draftKey, pending, unknownSave, t.profileDraftStorageError]);

	const addressRequiredNow = placesRequireAddress(servicePlaces);
	const deviceTz = deviceTimeZone();
	const showTimezoneMismatch = Boolean(timezone && deviceTz && timezone !== deviceTz);

	const applySavedSnapshot = useCallback((user: Profile, snapshotJson: string) => {
		const sent = JSON.parse(snapshotJson) as typeof draft;
		const nextCity = cityFromProfile(user);
		const normalized = {
			...sent,
			name: user.name ?? '',
			descriptionEn: user.descriptionEn ?? '',
			descriptionUk: user.descriptionUk ?? '',
			massageTypes: user.massageTypes,
			yearsOfExperience: user.yearsOfExperience == null ? '' : String(user.yearsOfExperience),
			acceptsChildren: user.acceptsChildren,
			communicationLanguages: user.communicationLanguages ?? [],
			socialLinks: user.socialLinks ?? [],
			professionLabels: user.professionLabels,
			customMassageType: '',
			city: cityLabelFromProfile(user, locale),
			selectedCity: nextCity,
			addresses: user.addresses.length ? user.addresses : [''],
			servicePlaces: user.servicePlaces,
			homeVisitMinHours: parseHomeVisitMinHours(user.homeVisitMinHours),
			homeVisitTravelNoteEn: user.homeVisitTravelNoteEn ?? '',
			homeVisitTravelNoteUk: user.homeVisitTravelNoteUk ?? '',
			phone: user.phone ?? undefined,
			timezone: user.timezone?.trim() || DEFAULT_MASSEUR_TIME_ZONE,
			bookingLeadHours: user.bookingLeadHours as BookingLeadHours,
			cancelCutoffHours: user.cancelCutoffHours as CancelCutoffHours,
			reminderHours: user.reminderHours as ResolvedReminderHours,
		};
		const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
		setName(current => same(current, sent.name) ? normalized.name : current);
		setDescriptionEn(current => same(current, sent.descriptionEn) ? normalized.descriptionEn : current);
		setDescriptionUk(current => same(current, sent.descriptionUk) ? normalized.descriptionUk : current);
		setMassageTypes(current => same(current, sent.massageTypes) ? normalized.massageTypes : current);
		setYearsOfExperience(current => same(current, sent.yearsOfExperience) ? normalized.yearsOfExperience : current);
		setAcceptsChildren(current => same(current, sent.acceptsChildren) ? normalized.acceptsChildren : current);
		setCommunicationLanguages(current => same(current, sent.communicationLanguages) ? normalized.communicationLanguages : current);
		setSocialLinks(current => same(current, sent.socialLinks) ? normalized.socialLinks : current);
		setProfessionLabels(current => same(current, sent.professionLabels) ? normalized.professionLabels : current);
		setCity(current => same(current, sent.city) ? normalized.city : current);
		setSelectedCity(current => same(current, sent.selectedCity) ? normalized.selectedCity : current);
		setAddresses(current => same(current, sent.addresses) ? normalized.addresses : current);
		setServicePlaces(current => same(current, sent.servicePlaces) ? normalized.servicePlaces : current);
		setHomeVisitMinHours(current => same(current, sent.homeVisitMinHours) ? normalized.homeVisitMinHours : current);
		setHomeVisitTravelNoteEn(current => same(current, sent.homeVisitTravelNoteEn) ? normalized.homeVisitTravelNoteEn : current);
		setHomeVisitTravelNoteUk(current => same(current, sent.homeVisitTravelNoteUk) ? normalized.homeVisitTravelNoteUk : current);
		setPhone(current => same(current, sent.phone) ? normalized.phone : current);
		setTimezone(current => same(current, sent.timezone) ? normalized.timezone : current);
		setBookingLeadHours(current => same(current, sent.bookingLeadHours) ? normalized.bookingLeadHours : current);
		setCancelCutoffHours(current => same(current, sent.cancelCutoffHours) ? normalized.cancelCutoffHours : current);
		setReminderHours(current => same(current, sent.reminderHours) ? normalized.reminderHours : current);
		baselineRef.current = JSON.stringify(normalized);
		setBaseline(baselineRef.current);
	}, [locale]);

	const verifyUnknownSave = useCallback(async () => {
		if (!unknownSave || !navigator.onLine || checkInFlightRef.current) return;
		checkInFlightRef.current = true;
		setCheckingSave(true);
		setSaveCheckInconclusive(false);
		try {
			const user = await checkDashboardSave(unknownSave.snapshot);
			if (!user) {
				setSaveCheckInconclusive(true);
				return;
			}
			setSavedProfile(user);
			applySavedSnapshot(user, unknownSave.draftJson);
			await availabilityRef.current?.acknowledge(unknownSave.snapshot.changes);
			window.dispatchEvent(new Event(SCHEDULE_CHANGED_EVENT));
			setVisibilityReload(key => key + 1);
			operationRef.current = null;
			setUnknownSave(null);
			toast.success(t.profileSaved);
			if (latestDraftRef.current !== baselineRef.current || (availabilityRef.current?.snapshot().length ?? 0) > 0) {
				toast.info(t.profileUnsavedChanges);
			}
			try {
				if (!(await updateSession())) toast.warning(t.profileSessionRefreshError);
			} catch {
				toast.warning(t.profileSessionRefreshError);
			}
		} catch {
			// A failed comparison leaves the result unknown for a later check.
			setSaveCheckInconclusive(true);
		} finally {
			checkInFlightRef.current = false;
			setCheckingSave(false);
		}
	}, [unknownSave, updateSession, applySavedSnapshot, t.profileSaved, t.profileUnsavedChanges, t.profileSessionRefreshError]);
	const verifyUnknownSaveRef = useRef(verifyUnknownSave);
	useEffect(() => {
		verifyUnknownSaveRef.current = verifyUnknownSave;
	}, [verifyUnknownSave]);
	useEffect(() => {
		if (!unknownSave) return;
		const timer = window.setTimeout(() => void verifyUnknownSaveRef.current(), 0);
		const retry = () => void verifyUnknownSaveRef.current();
		window.addEventListener('online', retry);
		return () => {
			window.clearTimeout(timer);
			window.removeEventListener('online', retry);
		};
	}, [unknownSave]);

	function restoreDraft() {
		try {
			const saved = JSON.parse(storedDraft ?? '') as {
				draft: typeof draft;
				changes: { start: string; active: boolean }[];
				operation?: { snapshot: DashboardSaveSnapshot; draftJson: string } | null;
			};
			if (!saved.draft || !Array.isArray(saved.changes)) throw new Error('invalid draft');
			const d = saved.draft;
			setName(d.name);
			setDescriptionEn(d.descriptionEn);
			setDescriptionUk(d.descriptionUk);
			setMassageTypes(d.massageTypes);
			setYearsOfExperience(d.yearsOfExperience);
			setAcceptsChildren(d.acceptsChildren);
			setCommunicationLanguages(d.communicationLanguages);
			setSocialLinks(d.socialLinks);
			setProfessionLabels(d.professionLabels);
			setCustomMassageType(d.customMassageType);
			setCity(d.city);
			setSelectedCity(d.selectedCity);
			setAddresses(d.addresses);
			setServicePlaces(d.servicePlaces);
			setHomeVisitMinHours(d.homeVisitMinHours);
			setHomeVisitTravelNoteEn(d.homeVisitTravelNoteEn);
			setHomeVisitTravelNoteUk(d.homeVisitTravelNoteUk);
			setPhone(d.phone);
			setPhoneCountry(d.phoneCountry);
			setTimezone(d.timezone);
			setBookingLeadHours(d.bookingLeadHours);
			setCancelCutoffHours(d.cancelCutoffHours);
			setReminderHours(d.reminderHours);
			availabilityRef.current?.restore(saved.changes);
			if (saved.operation) {
				operationRef.current = saved.operation;
				setUnknownSave(saved.operation);
			}
			setStoredDraft(null);
		} catch {
			toast.error(t.profileDraftStorageError);
		}
	}

	function applyCitySelection(next: CanonicalCity | null) {
		setSelectedCity(next);
		if (!next) return;
		const suggested = next.timeZone?.trim();
		if (
			suggested &&
			(!timezone.trim() || timezone === DEFAULT_MASSEUR_TIME_ZONE)
		) {
			setTimezone(suggested);
		}
	}


	function linesToSave(lines: string[]) {
		return lines.map(line => line.trim()).filter(Boolean);
	}

	function buildProfilePayload(cityObj: CanonicalCity | null, addressLines: string[]) {
		return masseurProfileSchema.safeParse({
			name,
			descriptionEn,
			descriptionUk,
			massageTypes,
			yearsOfExperience: yearsPayload(yearsOfExperience),
			acceptsChildren,
			professionLabels,
			communicationLanguages: communicationLanguages.length ? communicationLanguages : undefined,
			socialLinks,
			city: cityObj,
			servicePlaces,
			homeVisitMinHours,
			homeVisitTravelNoteEn,
			homeVisitTravelNoteUk,
			addresses: linesToSave(addressLines),
			phone: phone ?? '',
			timezone,
			preferredLocale: locale,
		});
	}

	function saveErrorText(code: string | undefined, cityMissing: boolean) {
		if (code === 'service_place_required') return t.profileServicePlaceRequired;
		if (code === 'home_visit_travel_note_required') {
			return t.profileHomeVisitTravelNoteRequired;
		}
		if (
			code === 'profession_label_required' ||
			code === 'invalid_profession_label'
		) {
			return t.profileProfessionRequired;
		}
		if (code === 'too_many_addresses') return t.profileTooManyAddresses;
		if (code === 'address_required' || code === 'invalid_type' || cityMissing) {
			return t.profileAddressRequired;
		}
		if (code === 'invalid_years_of_experience') return t.profileYearsInvalid;
		if (code === 'invalid_social_link') return t.socialLinkInvalid;
		if (code === 'phone_country_excluded') return t.authPhoneCountryExcluded;
		if (code === 'invalid_phone') return t.authInvalidPhone;
		return t.profileSaveError;
	}

	function toggleProfession(id: ProfessionLabelId) {
		setProfessionLabels(current =>
			current.includes(id) ? current.filter(item => item !== id) : [...current, id],
		);
	}

	function toggleServicePlace(id: ServicePlaceId) {
		setServicePlaces(current =>
			current.includes(id) ? current.filter(item => item !== id) : [...current, id],
		);
	}

	function toggleMassageType(id: MassageTypeValue) {
		setMassageTypes(current =>
			current.includes(id) ? current.filter(item => item !== id) : [...current, id],
		);
	}

	function addCustomMassageType() {
		const trimmed = customMassageType.trim().replace(/\s+/g, ' ');
		if (!trimmed) return;

		const matchingPreset = MASSAGE_TYPE_IDS.find(
			id => getMassageTypeLabel(id, locale).toLowerCase() === trimmed.toLowerCase(),
		);

		if (matchingPreset) {
			if (massageTypes.includes(matchingPreset)) {
				toast.error(t.profileMassageTypeCustomExists);
				return;
			}
			setMassageTypes(current => [...current, matchingPreset]);
			setCustomMassageType('');
			return;
		}

		if (hasSameMassageTypeLabel(massageTypes, trimmed, locale)) {
			toast.error(t.profileMassageTypeCustomExists);
			return;
		}

		const next = makeCustomMassageType(trimmed);
		if (!next) return;

		setMassageTypes(current => [...current, next]);
		setCustomMassageType('');
	}

	async function saveProfile() {
		if (unknownSave || saveInFlightRef.current) return;
		const parsed = buildProfilePayload(selectedCity, addresses);
		if (!parsed.success) {
			selectTab('profile');
			toast.error(saveErrorText(zodErrorCode(parsed.error), !selectedCity));
			return;
		}
		const changes = availabilityRef.current?.snapshot() ?? [];
		if (changes.length > MAX_AVAILABILITY_CHANGES_PER_REQUEST) {
			selectTab('schedule');
			toast.error(t.availabilityDraftLimit);
			return;
		}
		const savedDraftJson = draftJson;
		const settings = { bookingLeadHours, cancelCutoffHours, reminderHours };
		const snapshot = { profile: parsed.data, settings, changes };
		saveInFlightRef.current = true;
		const operation = { snapshot, draftJson: savedDraftJson };
		operationRef.current = operation;
		try {
			localStorage.setItem(draftKey, JSON.stringify({ draft, changes, operation }));
		} catch {
			toast.warning(t.profileDraftStorageError);
		}
		setPending(true);
		try {
			const response = await fetch('/api/masseur/profile', {
				method: 'PATCH',
				signal: AbortSignal.timeout(30_000),
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(snapshot),
			});
			const result = await response.json().catch(() => null) as {
				error?: string;
				start?: string;
				user?: Profile;
				cutoffRaised?: boolean;
			} | null;
			if (response.status >= 500 || response.status === 408 || (response.ok && !result?.user)) {
				setUnknownSave({ snapshot, draftJson: savedDraftJson });
				toast.warning(t.profileSaveUnknown);
				return;
			}
			if (!response.ok || !result?.user) {
				operationRef.current = null;
				const aboutHours = ['slot_booked', 'time_off', 'slot_in_past', 'out_of_hours'];
				selectTab(aboutHours.includes(result?.error ?? '') ? 'schedule' : 'profile');
				if (result?.error === 'slot_booked' && result.start) {
					setConflictStart(result.start);
					toast.error(t.availabilitySlotBookedLocked, {
						description: new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', {
							dateStyle: 'medium', timeStyle: 'short', timeZone: resolveTimeZone(savedProfile.timezone),
						}).format(new Date(result.start)),
					});
				} else if (result?.error === 'time_off') {
					toast.error(t.timeOffSlotLocked);
					await availabilityRef.current?.reload();
				} else if (result?.error === 'slot_in_past') {
					toast.error(t.availabilityBookSlotPast);
				} else if (result?.error === 'out_of_hours') {
					toast.error(t.availabilityOutOfHours);
				} else if (result?.error === 'CUTOFF_TOO_LOW') {
					toast.error(t.bookingRulesSaveError);
				} else {
					toast.error(saveErrorText(result?.error, false));
				}
				return;
			}
			setSavedProfile(result.user);
			setConflictStart(null);
			applySavedSnapshot(result.user, savedDraftJson);
			operationRef.current = null;
			setVisibilityReload(key => key + 1);
			await availabilityRef.current?.acknowledge(changes);
			window.dispatchEvent(new Event(SCHEDULE_CHANGED_EVENT));
			if (!result.user.massageTypes.length) {
				toast.warning(t.profileSaved, { description: t.profileHiddenNoMassageTypes });
			} else {
				toast.success(t.profileSaved);
			}
			if (latestDraftRef.current !== baselineRef.current || (availabilityRef.current?.snapshot().length ?? 0) > 0) {
				toast.info(t.profileUnsavedChanges);
			}
			if (result.cutoffRaised) toast.info(t.bookingRulesCutoffRaised.replaceAll('{n}', String(result.user.cancelCutoffHours)));
			try {
				if (!(await updateSession())) toast.warning(t.profileSessionRefreshError);
			} catch {
				toast.warning(t.profileSessionRefreshError);
			}
		} catch {
			setUnknownSave({ snapshot, draftJson: savedDraftJson });
			toast.warning(t.profileSaveUnknown);
		} finally {
			saveInFlightRef.current = false;
			setPending(false);
		}
	}

	async function saveProfilePhoto(payload: {
		blob: Blob;
		width: number;
		height: number;
	}) {
		setPhotoPending(true);

		try {
			const formData = new FormData();
			formData.append('photo', payload.blob, 'profile.jpg');

			const response = await fetch('/api/masseur/profile', {
				method: 'POST',
				body: formData,
			});

			if (!response.ok) {
				const data = (await response.json()) as { error?: string };
				toast.error(mapPhotoError(data.error, t));
				return false;
			}

			const data = (await response.json()) as { user: Profile };
			setImage(data.user.image);
			toast.success(t.profilePhotoUpdated);
			await updateSession();
			return true;
		} catch {
			toast.error(t.profileSaveError);
			return false;
		} finally {
			setPhotoPending(false);
		}
	}

	async function deletePhoto() {
		setPhotoPending(true);

		try {
			const response = await fetch('/api/masseur/profile', {
				method: 'DELETE',
			});

			if (!response.ok) {
				toast.error(t.profileSaveError);
				return;
			}

			const data = (await response.json()) as { user: Profile };
			setImage(data.user.image);
			toast.success(t.profilePhotoRemoved);
			await updateSession();
		} catch {
			toast.error(t.profileSaveError);
		} finally {
			setPhotoPending(false);
		}
	}

	const displayName = name.trim() || profile.email || '?';
	const initials = initialsFromName(displayName);
	const unsaved: Record<DashboardTab, boolean> = {
		today: false,
		schedule: scheduleDraft.length > 0,
		profile: draftJson !== baseline,
	};
	const showSaveBar = tab !== 'today' || unsaved.schedule || unsaved.profile || pending;

	return (
		<main {...mainContentProps} className='flex flex-1 flex-col bg-background pt-10'>
			<div className='mx-auto w-full max-w-page flex-1 px-[15px] pb-10'>
				<div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4'>
					<h1 className='font-display text-4xl tracking-[-0.03em] text-foreground sm:text-5xl'>
						{t.masseurPageTitle}
					</h1>
					<NotificationNavLink href='/masseur/notifications' portal='masseur' />
				</div>

				{!emailVerified ? (
					<EmailVerificationBanner portal='masseur' />
				) : null}

				{storedDraft ? (
					<div role='status' className='mt-6 rounded-xl border border-surface-border p-4'>
						<p>{t.profileRestoreDraft}</p>
						<div className='mt-3 flex flex-wrap gap-3'>
							<Button onClick={restoreDraft}>{t.profileRestoreAction}</Button>
							<Button variant='secondary' onClick={() => {
								try { localStorage.removeItem(draftKey); setStoredDraft(null); }
								catch { toast.error(t.profileDraftStorageError); }
							}}>{t.profileDiscardAction}</Button>
						</div>
					</div>
				) : null}
				{draftStorageError ? <p role='alert' className='mt-4 text-sm text-muted'>{t.profileDraftStorageError}</p> : null}
				{conflictStart ? (
					<div role='alert' className='mt-6 rounded-xl border border-surface-border p-4'>
						<p>{t.availabilitySlotBookedLocked}{' '}
							{new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', {
								dateStyle: 'medium', timeStyle: 'short', timeZone: resolveTimeZone(savedProfile.timezone),
							}).format(new Date(conflictStart))}
						</p>
						<Button className='mt-3' variant='secondary' onClick={() => {
							availabilityRef.current?.discardChange(conflictStart);
							setConflictStart(null);
						}}>{t.profileDiscardConflictingHour}</Button>
					</div>
				) : null}
				{unknownSave ? (
					<div role='status' className='mt-6 rounded-xl border border-surface-border p-4'>
						<p>{t.profileSaveUnknown}</p>
						{saveCheckInconclusive ? <p className='mt-2 text-sm text-muted'>{t.profileCheckInconclusive}</p> : null}
						<Button className='mt-3' variant='secondary' loading={checkingSave}
							loadingLabel={t.authPleaseWait} onClick={() => void verifyUnknownSave()}>
							{t.profileCheckSave}
						</Button>
						{saveCheckInconclusive ? (
							<Button className='ml-3 mt-3' variant='ghost' onClick={() => {
								operationRef.current = null;
								setUnknownSave(null);
								setSaveCheckInconclusive(false);
							}}>{t.profileContinueEditing}</Button>
						) : null}
					</div>
				) : null}

				<DashboardTabList tab={tab} onSelect={selectTab} unsaved={unsaved} />
				<Suspense fallback={null}>
					<DashboardAddressSync onChange={syncFromAddress} />
				</Suspense>

				<div role='tabpanel' id='dashboard-panel-today' aria-labelledby='dashboard-tab-today' hidden={tab !== 'today'}>
					<MasseurTodaySection />
				</div>

				<div role='tabpanel' id='dashboard-panel-profile' aria-labelledby='dashboard-tab-profile' hidden={tab !== 'profile'}>
					<PublicProfileSection
						t={t}
						reloadKey={visibilityReload}
						hasUnsavedChanges={draftJson !== baseline || scheduleDraft.length > 0}
					/>

					<ProfileGeneralSection
						t={t}
						locale={locale}
						email={profile.email}
						displayName={displayName}
						initials={initials}
						image={image}
						photoPending={photoPending}
						photoModalOpen={photoModalOpen}
						onPhotoModalOpenChange={setPhotoModalOpen}
						onSaveProfilePhoto={saveProfilePhoto}
						onDeletePhoto={() => void deletePhoto()}
						name={name}
						onNameChange={setName}
						communicationLanguages={communicationLanguages}
						setCommunicationLanguages={setCommunicationLanguages}
						phone={phone}
						onPhoneChange={setPhone}
						phoneCountry={phoneCountry}
						onPhoneCountryChange={setPhoneCountry}
						timezone={timezone}
						onTimezoneChange={setTimezone}
						showTimezoneMismatch={showTimezoneMismatch}
						descriptionLocale={descriptionLocale}
						onDescriptionLocaleChange={setDescriptionLocale}
						descriptionEn={descriptionEn}
						onDescriptionEnChange={setDescriptionEn}
						descriptionUk={descriptionUk}
						onDescriptionUkChange={setDescriptionUk}
						yearsOfExperience={yearsOfExperience}
						onYearsOfExperienceChange={setYearsOfExperience}
						acceptsChildren={acceptsChildren}
						onAcceptsChildrenChange={setAcceptsChildren}
					/>

					<ProfileSocialSection
						t={t}
						socialLinks={socialLinks}
						onSocialLinksChange={setSocialLinks}
					/>

					<ProfileServicesSection
						t={t}
						locale={locale}
						professionLabels={professionLabels}
						onToggleProfession={toggleProfession}
						massageTypes={massageTypes}
						onToggleMassageType={toggleMassageType}
						customMassageType={customMassageType}
						onCustomMassageTypeChange={setCustomMassageType}
						onAddCustomMassageType={addCustomMassageType}
					/>

					<MasseurGallery editable />

					<ProfileAddressSection
						t={t}
						locale={locale}
						city={city}
						onCityChange={setCity}
						onSelectCity={applyCitySelection}
						servicePlaces={servicePlaces}
						hasMassageTypes={massageTypes.length > 0}
						onToggleServicePlace={toggleServicePlace}
						homeVisitMinHours={homeVisitMinHours}
						onHomeVisitMinHoursChange={setHomeVisitMinHours}
						homeVisitTravelNoteEn={homeVisitTravelNoteEn}
						onHomeVisitTravelNoteEnChange={setHomeVisitTravelNoteEn}
						homeVisitTravelNoteUk={homeVisitTravelNoteUk}
						onHomeVisitTravelNoteUkChange={setHomeVisitTravelNoteUk}
						addresses={addresses}
						onAddressChange={(index, value) =>
							setAddresses(current =>
								current.map((line, lineIndex) => (lineIndex === index ? value : line)),
							)
						}
						onAddAddress={() =>
							setAddresses(current =>
								current.length >= MAX_ADDRESSES ? current : [...current, ''],
							)
						}
						onRemoveAddress={index =>
							setAddresses(current => {
								const next = current.filter((_, lineIndex) => lineIndex !== index);
								return next.length > 0 ? next : [''];
							})
						}
						addressRequired={addressRequiredNow}
					/>

					<BookingRulesSection
						t={t}
						locale={locale}
						bookingLeadHours={bookingLeadHours}
						onBookingLeadHoursChange={setBookingLeadHours}
						cancelCutoffHours={cancelCutoffHours}
						onCancelCutoffHoursChange={setCancelCutoffHours}
						reminderHours={reminderHours}
						onReminderHoursChange={setReminderHours}
					/>

					<ProfileReviewsSection />

					<MyComplaintsSection portal='masseur' />

					<AccountAccessSection portal='masseur' />

					<DeleteAccountSection portal='masseur' />
				</div>

				<div role='tabpanel' id='dashboard-panel-schedule' aria-labelledby='dashboard-tab-schedule' hidden={tab !== 'schedule'}>
					<MasseurAvailabilityCalendar
						ref={availabilityRef}
						onDraftChange={onScheduleDraftChange}
						hasUnsavedDashboardChanges={() => draftJson !== baselineRef.current || scheduleDraft.length > 0}
						savingDashboard={pending || Boolean(unknownSave) || Boolean(storedDraft)}
						massageTypes={savedProfile.massageTypes}
						servicePlaces={savedProfile.servicePlaces}
						homeVisitMinHours={parseHomeVisitMinHours(savedProfile.homeVisitMinHours)}
						homeVisitTravelNoteEn={savedProfile.homeVisitTravelNoteEn}
						homeVisitTravelNoteUk={savedProfile.homeVisitTravelNoteUk}
					/>
					<Suspense fallback={null}>
						<MasseurSlotDeepLink calendarRef={availabilityRef} />
					</Suspense>

					<MasseurTimeOffSection onChanged={() => void availabilityRef.current?.reload()} />

					<MasseurBulkCancel
						onCancelled={() => {
							void availabilityRef.current?.reload();
							window.dispatchEvent(new Event(SCHEDULE_CHANGED_EVENT));
						}}
					/>

					<MasseurRecentCancellations timeZone={timezone} />
				</div>
			</div>

			{showSaveBar ? (
				<div className='sticky bottom-0 z-40 border-t border-surface-border bg-background/90 py-3 backdrop-blur-md'>
					<div className='mx-auto flex w-full max-w-page flex-wrap items-center justify-start gap-3 px-[15px]'>
						<Button
							className='gap-2'
							disabled={!draftReady || Boolean(storedDraft) || Boolean(unknownSave) || scheduleDraft.length > MAX_AVAILABILITY_CHANGES_PER_REQUEST}
							loading={pending}
							loadingLabel={t.authPleaseWait}
							onClick={() => void saveProfile()}
						>
							<CheckIcon />
							{t.dashboardSave}
						</Button>
					</div>
				</div>
			) : null}
		</main>
	);
}
