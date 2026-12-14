'use client';

import type { CommunicationLanguageValue } from '@/lib/communication-languages';
import { initialsFromName } from '@/lib/initials';
import { Suspense, useRef, useState } from 'react';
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
import { DeleteAccountSection } from '@/components/delete-account-section';
import { MasseurGallery } from '@/components/masseur-gallery';
import { MasseurBulkCancel } from '@/components/masseur-bulk-cancel';
import { MasseurRecentCancellations } from '@/components/masseur-recent-cancellations';
import { MasseurSlotDeepLink } from '@/components/masseur-slot-deep-link';
import { NotificationNavLink } from '@/components/notification-nav-link';
import {
	DEFAULT_MASSEUR_TIME_ZONE,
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
import { portalRequestHeaders } from '@/lib/portals';
import { masseurProfileSchema, zodErrorCode } from '@/lib/validation';
import type { ProfessionLabelId } from '@/lib/profession-labels';
import {
	MAX_ADDRESSES,
	placesRequireAddress,
	type ServicePlaceId,
} from '@/lib/service-places';
import { cityFromProfile, cityLabelFromProfile, mapPhotoError } from './helpers';
import type { DashboardViewProps, Profile } from './types';
import { EmailVerifyBanner } from './email-verify-banner';
import type { SocialLink } from '@/lib/social-links';
import { ProfileGeneralSection } from './profile-general-section';
import { ProfileSocialSection } from './profile-social-section';
import { ProfileServicesSection } from './profile-services-section';
import { ProfileAddressSection } from './profile-address-section';
import { BookingRulesSection } from './booking-rules-section';
import { PublicProfileSection } from './public-profile-section';
import { ProfileReviewsSection } from './profile-reviews-section';
import { mainContentProps } from '@/lib/main-content';

function yearsPayload(raw: string): number | null {
	const trimmed = raw.trim();
	if (!trimmed) return null;
	return Number(trimmed);
}

export function DashboardView({ profile }: DashboardViewProps) {
	const { t, locale } = useLanguage();
	const { update: updateSession } = useSession();
	const availabilityRef = useRef<AvailabilityCalendarHandle>(null);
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
	const [resendPending, setResendPending] = useState(false);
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

	const addressRequiredNow = placesRequireAddress(servicePlaces);
	const deviceTz = deviceTimeZone();
	const showTimezoneMismatch = Boolean(timezone && deviceTz && timezone !== deviceTz);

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

	function syncProfileCityFields(user: Profile) {
		const nextCity = cityFromProfile(user);
		const nextLabel = cityLabelFromProfile(user, locale);
		setCity(nextLabel);
		setSelectedCity(nextCity);
		setAddresses(user.addresses.length > 0 ? user.addresses : ['']);
		setServicePlaces(user.servicePlaces);
		setHomeVisitMinHours(parseHomeVisitMinHours(user.homeVisitMinHours));
		setHomeVisitTravelNoteEn(user.homeVisitTravelNoteEn ?? '');
		setHomeVisitTravelNoteUk(user.homeVisitTravelNoteUk ?? '');
		setProfessionLabels(user.professionLabels);
		setCommunicationLanguages(user.communicationLanguages ?? []);
		setPhone(user.phone ?? undefined);
		setTimezone(user.timezone?.trim() || DEFAULT_MASSEUR_TIME_ZONE);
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
		const parsed = buildProfilePayload(selectedCity, addresses);

		if (!parsed.success) {
			toast.error(saveErrorText(zodErrorCode(parsed.error), !selectedCity));
			return;
		}

		setPending(true);

		try {
			const availabilitySaved = await availabilityRef.current?.save();
			if (availabilitySaved === false) {
				return;
			}

			const [profileResponse, bookingSettingsResponse] = await Promise.all([
				fetch('/api/masseur/profile', {
					method: 'PATCH',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(parsed.data),
				}),
				fetch('/api/masseur/booking-settings', {
					method: 'PATCH',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						bookingLeadHours,
						cancelCutoffHours,
						reminderHours,
					}),
				}),
			]);

			const profileData = (await profileResponse.json().catch(() => null)) as {
				error?: string;
				user?: Profile;
			} | null;

			if (!profileResponse.ok || !profileData?.user) {
				toast.error(saveErrorText(profileData?.error, false));
				return;
			}

			const user = profileData.user;
			setSavedProfile(user);
			setVisibilityReload(key => key + 1);
			if (!user.massageTypes.length) {
				toast.warning(t.profileSaved, { description: t.profileHiddenNoMassageTypes });
			}

			const bookingData = (await bookingSettingsResponse.json().catch(() => null)) as {
				error?: string;
				cutoffRaised?: boolean;
				settings?: {
					bookingLeadHours: BookingLeadHours;
					cancelCutoffHours: CancelCutoffHours;
					reminderHours: ResolvedReminderHours;
				};
			} | null;

			if (!bookingSettingsResponse.ok || !bookingData?.settings) {
				toast.error(t.bookingRulesSaveError);
				return;
			}

			setName(user.name ?? '');
			setDescriptionEn(user.descriptionEn ?? '');
			setDescriptionUk(user.descriptionUk ?? '');
			setMassageTypes(user.massageTypes ?? []);
			setYearsOfExperience(
				user.yearsOfExperience == null ? '' : String(user.yearsOfExperience),
			);
			setAcceptsChildren(user.acceptsChildren);
			setProfessionLabels(user.professionLabels);
			setSocialLinks(user.socialLinks ?? []);
			syncProfileCityFields(user);
			setBookingLeadHours(bookingData.settings.bookingLeadHours);
			setCancelCutoffHours(bookingData.settings.cancelCutoffHours);
			setReminderHours(bookingData.settings.reminderHours);
			if (user.massageTypes.length > 0) toast.success(t.profileSaved);
			if (bookingData.cutoffRaised) {
				toast.success(
					t.bookingRulesCutoffRaised.replaceAll(
						'{n}',
						String(bookingData.settings.cancelCutoffHours),
					),
				);
			}
			await updateSession();
		} catch {
			toast.error(t.profileSaveError);
		} finally {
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

	async function resendVerification() {
		setResendPending(true);
		try {
			const response = await fetch('/api/auth/verify-email/resend', {
				method: 'POST',
				headers: portalRequestHeaders('masseur'),
			});
			if (!response.ok) {
				toast.error(t.profileSaveError);
				return;
			}
			toast.success(t.authVerifyEmailSent);
		} catch {
			toast.error(t.profileSaveError);
		} finally {
			setResendPending(false);
		}
	}

	const displayName = name.trim() || profile.email || '?';
	const initials = initialsFromName(displayName);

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
					<EmailVerifyBanner
						t={t}
						resendPending={resendPending}
						onResend={() => void resendVerification()}
					/>
				) : null}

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

				<PublicProfileSection t={t} reloadKey={visibilityReload} />

				<ProfileReviewsSection />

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

				<MasseurAvailabilityCalendar
					ref={availabilityRef}
					massageTypes={savedProfile.massageTypes}
					servicePlaces={savedProfile.servicePlaces}
					homeVisitMinHours={parseHomeVisitMinHours(savedProfile.homeVisitMinHours)}
					homeVisitTravelNoteEn={savedProfile.homeVisitTravelNoteEn}
					homeVisitTravelNoteUk={savedProfile.homeVisitTravelNoteUk}
				/>
				<Suspense fallback={null}>
					<MasseurSlotDeepLink calendarRef={availabilityRef} />
				</Suspense>

				<MasseurBulkCancel
					onCancelled={() => {
						void availabilityRef.current?.reload();
					}}
				/>

				<MasseurRecentCancellations timeZone={timezone} />

				<DeleteAccountSection portal='masseur' />
			</div>

			<div className='sticky bottom-0 z-40 border-t border-surface-border bg-background/90 py-3 backdrop-blur-md'>
				<div className='mx-auto flex w-full max-w-page flex-wrap items-center justify-start gap-3 px-[15px]'>
					<Button
						className='gap-2'
						loading={pending}
						loadingLabel={t.authPleaseWait}
						onClick={() => void saveProfile()}
					>
						<CheckIcon />
						{t.profileSave}
					</Button>
				</div>
			</div>
		</main>
	);
}
