'use client';

import { initialsFromName } from '@/lib/initials';
import { useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'sonner';
import { CityAutocomplete } from '@/components/city-autocomplete';
import { EmailVerificationBanner, type EmailDelivery } from '@/components/email-verification-banner';
import { Button } from '@/components/form/button';
import { FieldLabel } from '@/components/form/field-label';
import { Input } from '@/components/form/input';
import { CheckIcon } from '@/components/icons/check-icon';
import { ProfilePhotoEditor } from '@/components/profile-photo-editor';
import { SectionCard } from '@/components/section-card';
import { CLIENT_PROFILE_ID } from '@/lib/client-sections';
import { SectionTitle } from '@/components/section-title';
import { ProfileSocialSection } from '@/components/masseur-dashboard/profile-social-section';
import { useLanguage } from '@/components/language-provider';
import type { CanonicalCity } from '@/lib/city';
import { isCanonicalCity } from '@/lib/city';
import type { ClientProfile } from '@/lib/client-profile';
import type { CommunicationLanguageValue } from '@/lib/communication-languages';
import { CommunicationLanguagesField } from '@/components/communication-languages-field';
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
	const [image, setImage] = useState<string | null>(initialProfile.image);
	const [pending, setPending] = useState(false);
	const [completePending, setCompletePending] = useState(false);
	const [changedEmail, setChangedEmail] = useState<{ delivery: EmailDelivery; receivedAt: number }>();
	const [photoPending, setPhotoPending] = useState(false);
	const [photoModalOpen, setPhotoModalOpen] = useState(false);
	const [photoUnknown, setPhotoUnknown] = useState<'upload' | 'delete' | null>(null);
	const [photoChecking, setPhotoChecking] = useState(false);
	const [photoChecked, setPhotoChecked] = useState(false);
	const [photoSessionWarning, setPhotoSessionWarning] = useState(false);
	const photoLock = useRef(false);
	const profileLock = useRef(false);
	function applyProfile(data: ClientProfile) {
		setProfile(data);
		setName(current => current === name ? data.name?.trim() || '' : current);
		setEmail(current => current === email ? (isRealEmail(data.email) ? data.email : '') : current);
		setCityLabel(current => current === cityLabel ? data.cityLabel?.trim() || data.city?.trim() || '' : current);
		setCity(current => current === city ? cityFromProfile(data) : current);
		setCommunicationLanguages(current => current === communicationLanguages ? data.communicationLanguages ?? [] : current);
		setSocialLinks(current => current === socialLinks ? data.socialLinks ?? [] : current);
		setImage(data.image);
	}

	function applyPhoto(imageUrl: string | null) {
		setImage(imageUrl);
		setProfile(current => ({ ...current, image: imageUrl }));
	}

	async function refreshProfileSession() {
		try {
			setPhotoSessionWarning(!(await updateSession()));
		} catch {
			setPhotoSessionWarning(true);
		}
	}

	async function checkPhoto(kind: 'upload' | 'delete') {
		setPhotoChecking(true);
		setPhotoChecked(false);
		try {
			const response = await fetch('/api/client/profile', { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
			if (!response.ok) throw new Error('photo_check_failed');
			const data = (await response.json()) as { user: ClientProfile };
			if (!data.user || (data.user.image !== null && typeof data.user.image !== 'string')) throw new Error('invalid_photo_state');
			applyPhoto(data.user.image);
			setPhotoChecked(true);
			if (kind === 'delete' && data.user.image === null) {
				setPhotoUnknown(null);
				toast.success(t.profilePhotoRemoved);
				await refreshProfileSession();
			}
		} catch {
			toast.error(t.profilePhotoCheckError);
		} finally {
			setPhotoChecking(false);
		}
	}

	async function saveName() {
		if (!profile || profileLock.current || photoLock.current || photoModalOpen || photoUnknown) return;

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

		profileLock.current = true;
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
			await refreshProfileSession();
		} catch {
			toast.error(t.profileSaveError);
		} finally {
			profileLock.current = false;
			setPending(false);
		}
	}

	async function saveProfileComplete() {
		if (!profile || profileLock.current || photoLock.current || photoModalOpen || photoUnknown) return;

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

		profileLock.current = true;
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

			const data = (await response.json()) as { user: ClientProfile; verification?: EmailDelivery };
			applyProfile(data.user);
			if (data.verification) {
				setChangedEmail({ delivery: data.verification, receivedAt: Date.now() });
			} else {
				toast.success(t.profileSaved);
			}
			await refreshProfileSession();
		} catch {
			toast.error(t.profileSaveError);
		} finally {
			profileLock.current = false;
			setCompletePending(false);
		}
	}

	async function saveProfilePhoto(payload: {
		blob: Blob;
		width: number;
		height: number;
	}) {
		if (photoLock.current || profileLock.current || photoUnknown) return false;
		photoLock.current = true;
		setPhotoPending(true);
		setPhotoModalOpen(false);
		const controller = new AbortController();
		const timer = window.setTimeout(() => controller.abort(), 30_000);
		try {
			const formData = new FormData();
			formData.append('photo', payload.blob, 'profile.jpg');

			const response = await fetch('/api/client/profile', {
				method: 'POST',
				body: formData,
				signal: controller.signal,
			});

			if (!response.ok) {
				if (response.status >= 500) throw new Error('photo_result_unknown');
				const data = (await response.json().catch(() => null)) as {
					error?: string;
				} | null;
				toast.error(mapPhotoError(data?.error, t));
				return false;
			}

			const data = (await response.json()) as { user: ClientProfile };
			if (!data.user || typeof data.user.image !== 'string') throw new Error('invalid_photo_result');
			applyPhoto(data.user.image);
			toast.success(t.profilePhotoUpdated);
			await refreshProfileSession();
			return true;
		} catch {
			setPhotoUnknown('upload');
			await checkPhoto('upload');
			return true;
		} finally {
			window.clearTimeout(timer);
			photoLock.current = false;
			setPhotoPending(false);
		}
	}

	async function deletePhoto() {
		if (photoLock.current || profileLock.current || photoUnknown) return;
		photoLock.current = true;
		setPhotoPending(true);
		const controller = new AbortController();
		const timer = window.setTimeout(() => controller.abort(), 30_000);
		try {
			const response = await fetch('/api/client/profile', {
				method: 'DELETE',
				signal: controller.signal,
			});

			if (!response.ok) {
				if (response.status >= 500) throw new Error('photo_result_unknown');
				toast.error(t.profileSaveError);
				return;
			}

			const data = (await response.json()) as { user: ClientProfile };
			if (!data.user || data.user.image !== null) throw new Error('invalid_photo_result');
			applyPhoto(data.user.image);
			toast.success(t.profilePhotoRemoved);
			await refreshProfileSession();
		} catch {
			setPhotoUnknown('delete');
			await checkPhoto('delete');
		} finally {
			window.clearTimeout(timer);
			photoLock.current = false;
			setPhotoPending(false);
		}
	}

	const displayName = name.trim() || profile.email || '?';
	const initials = initialsFromName(displayName);
	const showEmailUnverified =
		isRealEmail(profile.email) && !profile.emailVerified;

return (
		<>
			<SectionCard id={CLIENT_PROFILE_ID} className='mt-10 scroll-mt-24'>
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
							disabled={photoPending || pending || photoModalOpen || Boolean(photoUnknown)}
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
					<EmailVerificationBanner key={changedEmail?.receivedAt} portal='client' changedEmail={changedEmail} />
				) : null}

				<div className='grid gap-8 sm:grid-cols-[220px_1fr]'>
					<ProfilePhotoEditor
						t={t}
						image={image}
						displayName={displayName}
						initials={initials}
						pending={photoPending || pending || completePending || Boolean(photoUnknown)}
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

						<CommunicationLanguagesField
							communicationLanguages={communicationLanguages}
							setCommunicationLanguages={setCommunicationLanguages}
							support={t.profilePreferredLanguageSupport}
						/>
					</div>
				</div>
			</SectionCard>

			{photoUnknown ? (
				<div role='status' className='mt-4 rounded-xl border border-surface-border p-4 text-sm'>
					<p>{t.profilePhotoUnknown}</p>
					<div className='mt-3 flex flex-wrap gap-2'>
						<Button variant='secondary' loading={photoChecking} onClick={() => void checkPhoto(photoUnknown)}>{t.profilePhotoCheck}</Button>
						<Button variant='secondary' disabled={photoChecking || !photoChecked} onClick={() => { setPhotoUnknown(null); void refreshProfileSession(); }}>{t.profilePhotoUseCurrent}</Button>
					</div>
				</div>
			) : null}
			{photoSessionWarning ? <p role='status' className='mt-4 text-sm text-muted'>{t.profilePhotoSessionWarning}</p> : null}

			<ProfileSocialSection
				t={t}
				socialLinks={socialLinks}
				onSocialLinksChange={setSocialLinks}
			/>

			<div className='mt-6'>
				<Button
					className='gap-2'
					disabled={photoPending || completePending || photoModalOpen || Boolean(photoUnknown)}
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

