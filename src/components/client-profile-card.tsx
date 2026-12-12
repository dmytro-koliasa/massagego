'use client';

import { initialsFromName } from '@/lib/initials';
import { useEffect, useId, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'sonner';
import { CityAutocomplete } from '@/components/city-autocomplete';
import { Button } from '@/components/form/button';
import { FieldLabel } from '@/components/form/field-label';
import { Input } from '@/components/form/input';
import { CheckIcon } from '@/components/icons/check-icon';
import { ProfilePhotoEditor } from '@/components/profile-photo-editor';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import { ProfileSocialSection } from '@/components/masseur-dashboard/profile-social-section';
import { useLanguage } from '@/components/language-provider';
import type { CanonicalCity } from '@/lib/city';
import { isCanonicalCity } from '@/lib/city';
import type { ClientProfile } from '@/lib/client-profile';
import {
	filterCommunicationLanguageSuggestions,
	getCommunicationLanguageLabel,
	MAX_COMMUNICATION_LANGUAGES,
	type CommunicationLanguageId,
	type CommunicationLanguageValue,
} from '@/lib/communication-languages';
import type { SocialLink } from '@/lib/social-links';
import { clientProfileSchema, EMAIL_MAX, NAME_MAX } from '@/lib/validation';

function isRealEmail(email: string | null | undefined) {
	const value = email?.trim().toLowerCase() ?? '';
	return Boolean(value) && !value.endsWith('@client.local');
}

/** Client profile inputs only: 16px (default Input is 14px). */
const CLIENT_PROFILE_INPUT_TEXT = '!text-base';

function cityFromProfile(profile: ClientProfile): CanonicalCity | null {
	const candidate = {
		placeId: profile.cityPlaceId ?? '',
		countryCode: profile.cityCountryCode ?? '',
		nameEn: profile.cityNameEn ?? profile.city ?? '',
		nameUk: profile.cityNameUk ?? profile.city ?? '',
		lat: profile.cityLat,
		lon: profile.cityLon,
	};
	return isCanonicalCity(candidate) ? candidate : null;
}

export function ClientProfileCard({
	initialProfile,
}: {
	initialProfile: ClientProfile;
}) {
	const { t, locale } = useLanguage();
	const { update: updateSession } = useSession();
	const [profile, setProfile] = useState(initialProfile);
	const [name, setName] = useState(initialProfile.name?.trim() || '');
	const [email, setEmail] = useState(
		isRealEmail(initialProfile.email) ? initialProfile.email : '',
	);
	const [cityLabel, setCityLabel] = useState(
		initialProfile.cityLabel?.trim() || initialProfile.city?.trim() || '',
	);
	const [city, setCity] = useState<CanonicalCity | null>(() =>
		cityFromProfile(initialProfile),
	);
	const [communicationLanguages, setCommunicationLanguages] = useState<
		CommunicationLanguageValue[]
	>(() => initialProfile.communicationLanguages ?? []);
	const [socialLinks, setSocialLinks] = useState<SocialLink[]>(
		() => initialProfile.socialLinks ?? [],
	);
	const [customLanguage, setCustomLanguage] = useState('');
	const [languageSuggestionsOpen, setLanguageSuggestionsOpen] = useState(false);
	const [image, setImage] = useState<string | null>(initialProfile.image);
	const [pending, setPending] = useState(false);
	const [completePending, setCompletePending] = useState(false);
	const [resendPending, setResendPending] = useState(false);
	const [photoPending, setPhotoPending] = useState(false);
	const [photoModalOpen, setPhotoModalOpen] = useState(false);
	const languageSuggestRef = useRef<HTMLDivElement>(null);
	const languageListId = useId();

	const uiLocale = locale === 'uk' ? 'uk' : 'en';
	const languageSuggestions = filterCommunicationLanguageSuggestions(
		customLanguage,
		uiLocale,
		communicationLanguages,
	);

	function applyProfile(data: ClientProfile) {
		setProfile(data);
		setName(data.name?.trim() || '');
		setEmail(isRealEmail(data.email) ? data.email : '');
		setCityLabel(data.cityLabel?.trim() || data.city?.trim() || '');
		setCity(cityFromProfile(data));
		setCommunicationLanguages(data.communicationLanguages ?? []);
		setSocialLinks(data.socialLinks ?? []);
		setImage(data.image);
	}

	async function saveName() {
		if (!profile) return;

		const parsed = clientProfileSchema.safeParse({
			name,
			communicationLanguages,
			socialLinks,
			city: city ?? undefined,
		});
		if (!parsed.success || !parsed.data.city) {
			toast.error(
				!parsed.success &&
					parsed.error.issues.some((i) => i.message === 'invalid_social_link')
					? t.socialLinkInvalid
					: t.profileSaveError,
			);
			return;
		}

		setPending(true);
		try {
			const response = await fetch('/api/client/profile', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(parsed.data),
			});

			if (!response.ok) {
				toast.error(t.profileSaveError);
				return;
			}

			const data = (await response.json()) as { user: ClientProfile };
			applyProfile(data.user);
			toast.success(t.profileSaved);
			await updateSession();
		} catch {
			toast.error(t.profileSaveError);
		} finally {
			setPending(false);
		}
	}

	async function saveProfileComplete() {
		if (!profile) return;

		const parsed = clientProfileSchema.safeParse({
			name,
			email: email.trim() || undefined,
			city: city ?? undefined,
			communicationLanguages,
			socialLinks,
		});
		if (!parsed.success || !parsed.data.email || !parsed.data.city) {
			toast.error(
				!parsed.success &&
					parsed.error.issues.some((i) => i.message === 'invalid_social_link')
					? t.socialLinkInvalid
					: t.profileSaveError,
			);
			return;
		}

		setCompletePending(true);
		try {
			const response = await fetch('/api/client/profile', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(parsed.data),
			});

			if (!response.ok) {
				const data = (await response.json().catch(() => null)) as {
					error?: string;
				} | null;
				toast.error(
					data?.error === 'email_taken' ? t.authEmailTaken : t.profileSaveError,
				);
				return;
			}

			const data = (await response.json()) as { user: ClientProfile };
			const emailChanged =
				!isRealEmail(profile.email) ||
				email.trim().toLowerCase() !== profile.email.toLowerCase();
			applyProfile(data.user);
			toast.success(emailChanged ? t.authVerifyEmailSent : t.profileSaved);
			await updateSession();
		} catch {
			toast.error(t.profileSaveError);
		} finally {
			setCompletePending(false);
		}
	}

	function toggleCommunicationLanguage(id: CommunicationLanguageValue) {
		const selected = communicationLanguages.includes(id);
		if (selected) {
			if (communicationLanguages.length <= 1) {
				toast.error(t.profilePreferredLanguageKeepOne);
				return;
			}
			setCommunicationLanguages(
				communicationLanguages.filter(value => value !== id),
			);
			return;
		}
		if (communicationLanguages.length >= MAX_COMMUNICATION_LANGUAGES) {
			toast.error(
				t.profilePreferredLanguageLimit.replace(
					'{max}',
					String(MAX_COMMUNICATION_LANGUAGES),
				),
			);
			return;
		}
		setCommunicationLanguages([...communicationLanguages, id]);
	}

	function addSuggestedCommunicationLanguage(id: CommunicationLanguageId) {
		if (communicationLanguages.includes(id)) {
			setCustomLanguage('');
			setLanguageSuggestionsOpen(false);
			return;
		}
		if (communicationLanguages.length >= MAX_COMMUNICATION_LANGUAGES) {
			toast.error(
				t.profilePreferredLanguageLimit.replace(
					'{max}',
					String(MAX_COMMUNICATION_LANGUAGES),
				),
			);
			return;
		}
		setCustomLanguage('');
		setLanguageSuggestionsOpen(false);
		setCommunicationLanguages([...communicationLanguages, id]);
	}

	useEffect(() => {
		function onPointerDown(event: MouseEvent) {
			if (!languageSuggestRef.current?.contains(event.target as Node)) {
				setLanguageSuggestionsOpen(false);
			}
		}
		document.addEventListener('pointerdown', onPointerDown);
		return () => document.removeEventListener('pointerdown', onPointerDown);
	}, []);

	async function resendVerification() {
		setResendPending(true);
		try {
			const response = await fetch('/api/auth/verify-email/resend', {
				method: 'POST',
				headers: { 'x-portal': 'client' },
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

	async function saveProfilePhoto(payload: {
		blob: Blob;
		width: number;
		height: number;
	}) {
		setPhotoPending(true);
		try {
			const formData = new FormData();
			formData.append('photo', payload.blob, 'profile.jpg');

			const response = await fetch('/api/client/profile', {
				method: 'POST',
				body: formData,
			});

			if (!response.ok) {
				const data = (await response.json().catch(() => null)) as {
					error?: string;
				} | null;
				toast.error(mapPhotoError(data?.error, t));
				return false;
			}

			const data = (await response.json()) as { user: ClientProfile };
			applyProfile(data.user);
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
			const response = await fetch('/api/client/profile', {
				method: 'DELETE',
			});

			if (!response.ok) {
				toast.error(t.profileSaveError);
				return;
			}

			const data = (await response.json()) as { user: ClientProfile };
			applyProfile(data.user);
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
	const showEmailUnverified =
		isRealEmail(profile.email) && !profile.emailVerified;

return (
		<>
			<SectionCard className='mt-10'>
				<div className='mb-6 text-left'>
					<SectionTitle>{t.profileGeneralTitle}</SectionTitle>
				</div>

				{!profile.profileComplete ? (
					<div className='mb-6 rounded-xl border border-accent/30 bg-accent-soft/40 p-4 text-left sm:p-5'>
						<h3 className='text-base font-semibold text-foreground'>
							{t.profileCompleteTitle}
						</h3>
						<p className='mt-1 text-sm text-muted'>{t.profileCompleteSupport}</p>
						<div className='mt-4 grid gap-4 sm:grid-cols-2'>
							<label className='block text-left sm:col-span-2'>
								<FieldLabel size='md'>{t.authEmail}</FieldLabel>
								<Input
									type='email'
									value={email}
									onChange={event => setEmail(event.target.value)}
									maxLength={EMAIL_MAX}
									required
									fullWidth
									className={CLIENT_PROFILE_INPUT_TEXT}
								/>
								<span className='mt-1.5 block text-xs text-muted'>
									{t.authEmailHint}
								</span>
							</label>
							<div className='sm:col-span-2'>
								<CityAutocomplete
									value={cityLabel}
									onChange={setCityLabel}
									onSelectCity={setCity}
									label={t.profileCity}
									placeholder={t.profileCityPlaceholder}
									lang={locale === 'en' ? 'en' : 'uk'}
									portal='client'
									labelSize='md'
									inputClassName={CLIENT_PROFILE_INPUT_TEXT}
									required
								/>
							</div>
						</div>
						<Button
							className='mt-4 gap-2'
							loading={completePending}
							loadingLabel={t.authPleaseWait}
							onClick={() => void saveProfileComplete()}
						>
							<CheckIcon />
							{t.profileCompleteSave}
						</Button>
					</div>
				) : null}

				{showEmailUnverified ? (
					<div className='mb-6 flex flex-col gap-3 rounded-xl border border-surface-border bg-background/50 p-4 text-left sm:flex-row sm:items-center sm:justify-between'>
						<p className='text-sm text-muted'>{t.profileEmailUnverified}</p>
						<Button
							variant='secondary'
							loading={resendPending}
							loadingLabel={t.authPleaseWait}
							onClick={() => void resendVerification()}
						>
							{t.profileResendVerification}
						</Button>
					</div>
				) : null}

				<div className='grid gap-8 sm:grid-cols-[220px_1fr]'>
					<ProfilePhotoEditor
						t={t}
						image={image}
						displayName={displayName}
						initials={initials}
						pending={photoPending}
						modalOpen={photoModalOpen}
						onModalOpenChange={setPhotoModalOpen}
						onSave={saveProfilePhoto}
						onDelete={() => void deletePhoto()}
					/>

					<div className='space-y-5'>
						<div
							className={
								profile.profileComplete
									? 'grid gap-x-2 gap-y-5 sm:grid-cols-2'
									: undefined
							}
						>
							<div className='text-left'>
								<FieldLabel as='label' htmlFor='client-profile-name' size='md'>
									{t.profileName}
								</FieldLabel>
								<Input
									id='client-profile-name'
									type='text'
									autoComplete='name'
									value={name}
									onChange={event => setName(event.target.value)}
									maxLength={NAME_MAX}
									placeholder={t.profileNamePlaceholder}
									fullWidth
									className={CLIENT_PROFILE_INPUT_TEXT}
								/>
							</div>

							{profile.profileComplete ? (
								<div className='text-left'>
									<FieldLabel
										as='label'
										htmlFor='client-profile-email'
										size='md'
									>
										{t.authEmail}
									</FieldLabel>
									<Input
										id='client-profile-email'
										type='email'
										value={profile.email}
										readOnly
										tabIndex={-1}
										onFocus={event => event.currentTarget.blur()}
										fullWidth
										className={`cursor-default focus:border-surface-border focus:ring-0 ${CLIENT_PROFILE_INPUT_TEXT}`}
									/>
								</div>
							) : null}
						</div>

						{profile.profileComplete ? (
							<CityAutocomplete
								value={cityLabel}
								onChange={setCityLabel}
								onSelectCity={setCity}
								label={t.profileCity}
								placeholder={t.profileCityPlaceholder}
								lang={locale === 'en' ? 'en' : 'uk'}
								portal='client'
								labelSize='md'
								inputClassName={CLIENT_PROFILE_INPUT_TEXT}
								required
							/>
						) : null}

						<div className='text-left'>
							<FieldLabel as='p' size='md'>
								{t.profilePreferredLanguage}
							</FieldLabel>
							<p className='mb-3 text-sm text-muted'>
								{t.profilePreferredLanguageSupport}
							</p>
							<div className='flex flex-wrap gap-2'>
								{communicationLanguages.map(id => {
									const label = getCommunicationLanguageLabel(id, uiLocale);
									return (
										<Button
											key={id}
											size='xs'
											variant='primary'
											aria-label={t.profilePreferredLanguageRemove.replace(
												'{language}',
												label,
											)}
											onClick={() => toggleCommunicationLanguage(id)}
											className='h-auto min-h-0 min-w-0 gap-1.5 px-3 py-1.5 text-xs'
										>
											<span>{label}</span>
											<span
												aria-hidden
												className='text-[20px] leading-none text-accent-foreground'
											>
												×
											</span>
										</Button>
									);
								})}
							</div>
							<div className='mt-3'>
								<div ref={languageSuggestRef} className='relative'>
									<Input
										type='text'
										value={customLanguage}
										placeholder={t.profilePreferredLanguageCustomPlaceholder}
										role='combobox'
										aria-autocomplete='list'
										aria-expanded={
											languageSuggestionsOpen && languageSuggestions.length > 0
										}
										aria-controls={languageListId}
										onChange={event => {
											setCustomLanguage(event.target.value);
											setLanguageSuggestionsOpen(true);
										}}
										onFocus={() => setLanguageSuggestionsOpen(true)}
										onKeyDown={event => {
											if (event.key === 'Escape') {
												setLanguageSuggestionsOpen(false);
												return;
											}
											if (event.key === 'Enter') {
												event.preventDefault();
												const first = languageSuggestions[0];
												if (first) {
													addSuggestedCommunicationLanguage(first.id);
												}
											}
										}}
										fullWidth
										className={CLIENT_PROFILE_INPUT_TEXT}
									/>
									{languageSuggestionsOpen && languageSuggestions.length > 0 ? (
										<ul
											id={languageListId}
											role='listbox'
											className='absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-auto rounded-lg border border-surface-border bg-background py-1 shadow-md'
										>
											{languageSuggestions.map(suggestion => (
												<li key={suggestion.id} role='option'>
													<button
														type='button'
														className='w-full px-3 py-2 text-left text-sm text-foreground hover:bg-accent/15'
														onClick={() =>
															addSuggestedCommunicationLanguage(suggestion.id)
														}
													>
														{suggestion.label}
													</button>
												</li>
											))}
										</ul>
									) : null}
								</div>
							</div>
						</div>
					</div>
				</div>
			</SectionCard>

			<ProfileSocialSection
				t={t}
				socialLinks={socialLinks}
				onSocialLinksChange={setSocialLinks}
				disabled={pending || completePending}
			/>

			<div className='mt-6'>
				<Button
					className='gap-2'
					loading={pending}
					loadingLabel={t.authPleaseWait}
					onClick={() => void saveName()}
				>
					<CheckIcon />
					{t.profileSave}
				</Button>
			</div>
		</>
	);
}

function mapPhotoError(
	code: string | undefined,
	t: ReturnType<typeof useLanguage>['t'],
) {
	switch (code) {
		case 'invalid_type':
			return t.profilePhotoInvalidType;
		case 'too_large':
			return t.profilePhotoTooLarge;
		default:
			return t.profileSaveError;
	}
}

