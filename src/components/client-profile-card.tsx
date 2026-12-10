'use client';

import { initialsFromName } from '@/lib/initials';
import Image from 'next/image';
import { useEffect, useId, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'sonner';
import { CityAutocomplete } from '@/components/city-autocomplete';
import { Button } from '@/components/form/button';
import { FieldLabel } from '@/components/form/field-label';
import { Input } from '@/components/form/input';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import { GalleryCropModal } from '@/components/gallery-crop-modal';
import { useLanguage } from '@/components/language-provider';
import type { CanonicalCity } from '@/lib/city';
import { isCanonicalCity } from '@/lib/city';
import {
	filterCommunicationLanguageSuggestions,
	getCommunicationLanguageLabel,
	MAX_COMMUNICATION_LANGUAGES,
	type CommunicationLanguageId,
	type CommunicationLanguageValue,
} from '@/lib/communication-languages';
import { shouldSkipImageOptimization } from '@/lib/upload-url';
import { clientProfileSchema, EMAIL_MAX, NAME_MAX } from '@/lib/validation';

type ClientProfile = {
	id: string;
	name: string | null;
	email: string;
	emailVerified: boolean;
	image: string | null;
	city: string | null;
	cityPlaceId: string | null;
	cityCountryCode: string | null;
	cityNameEn: string | null;
	cityNameUk: string | null;
	cityLat: number | null;
	cityLon: number | null;
	cityLabel?: string | null;
	communicationLanguages: CommunicationLanguageValue[];
	profileComplete: boolean;
};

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

export function ClientProfileCard() {
	const { t, locale } = useLanguage();
	const { data: session, status, update: updateSession } = useSession();
	const [profile, setProfile] = useState<ClientProfile | null>(null);
	const [loading, setLoading] = useState(true);
	const [name, setName] = useState('');
	const [email, setEmail] = useState('');
	const [cityLabel, setCityLabel] = useState('');
	const [city, setCity] = useState<CanonicalCity | null>(null);
	const [communicationLanguages, setCommunicationLanguages] = useState<
		CommunicationLanguageValue[]
	>([]);
	const [customLanguage, setCustomLanguage] = useState('');
	const [languageSuggestionsOpen, setLanguageSuggestionsOpen] = useState(false);
	const [image, setImage] = useState<string | null>(null);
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
		setImage(data.image);
	}

	const isAuthed = status === 'authenticated' && Boolean(session?.user);

	if (!isAuthed && (loading || profile !== null)) {
		setLoading(false);
		setProfile(null);
	}

	useEffect(() => {
		if (!isAuthed) return;

		let cancelled = false;

		(async () => {
			try {
				const response = await fetch('/api/client/profile', { cache: 'no-store' });
				if (cancelled) return;
				if (!response.ok) {
					setProfile(null);
					return;
				}
				const data = (await response.json()) as { user: ClientProfile };
				if (cancelled) return;
				applyProfile(data.user);
			} catch {
				if (!cancelled) setProfile(null);
			} finally {
				if (!cancelled) setLoading(false);
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [isAuthed, session?.user?.id]);

	async function saveName() {
		if (!profile) return;

		const parsed = clientProfileSchema.safeParse({
			name,
			communicationLanguages,
			city: city ?? undefined,
		});
		if (!parsed.success || !parsed.data.city) {
			toast.error(t.profileSaveError);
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
		});
		if (!parsed.success || !parsed.data.email || !parsed.data.city) {
			toast.error(t.profileSaveError);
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

	if (status === 'loading') {
		return null;
	}

	if (status !== 'authenticated') {
		return null;
	}

	if (loading) {
		return (
			<SectionCard className='mt-10'>
				<div className='h-40 animate-pulse rounded-lg bg-accent-soft' />
			</SectionCard>
		);
	}

	if (!profile) {
		return null;
	}

	const displayName = name.trim() || profile.email || '?';
	const initials = initialsFromName(displayName);
	const showEmailUnverified =
		isRealEmail(profile.email) && !profile.emailVerified;

	return (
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
							<span className='mt-1.5 block text-xs text-muted'>{t.authEmailHint}</span>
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
						className='mt-4'
						disabled={completePending}
						onClick={() => void saveProfileComplete()}
					>
						{completePending ? t.authPleaseWait : t.profileCompleteSave}
					</Button>
				</div>
			) : null}

			{showEmailUnverified ? (
				<div className='mb-6 flex flex-col gap-3 rounded-xl border border-surface-border bg-background/50 p-4 text-left sm:flex-row sm:items-center sm:justify-between'>
					<p className='text-sm text-muted'>{t.profileEmailUnverified}</p>
					<Button
						variant='secondary'
						disabled={resendPending}
						onClick={() => void resendVerification()}
					>
						{resendPending ? t.authPleaseWait : t.profileResendVerification}
					</Button>
				</div>
			) : null}

			<div className='grid gap-8 sm:grid-cols-[220px_1fr]'>
				{/* Below sm the photo stacks above fields — full section width, still square. */}
				<div className='flex w-full flex-col gap-4 sm:max-w-[220px]'>
					<button
						type='button'
						disabled={photoPending}
						onClick={() => setPhotoModalOpen(true)}
						// Without a photo the visible initials must be part of the name (WCAG 2.5.3).
						aria-label={
							image ? t.profilePhotoChange : `${initials}, ${t.profilePhotoAdd}`
						}
						className='group relative aspect-square w-full overflow-hidden rounded-xl border border-surface-border bg-accent-soft outline-none transition hover:border-accent focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-60'
					>
						{image ? (
							<Image
								src={image}
								alt={displayName}
								fill
								sizes='(min-width: 640px) 220px, 100vw'
								className='object-cover'
								unoptimized={shouldSkipImageOptimization(image)}
							/>
						) : (
							<div className='flex h-full w-full items-center justify-center text-3xl font-medium text-accent'>
								{initials}
							</div>
						)}
						<span className='pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition group-hover:bg-black/40 group-hover:opacity-100 group-focus-visible:bg-black/40 group-focus-visible:opacity-100'>
							<span className='flex h-11 w-11 items-center justify-center rounded-lg border border-white bg-accent/55 text-accent-foreground'>
								<CameraIcon />
							</span>
						</span>
					</button>

					<div className='flex w-full flex-col gap-2'>
						<Button
							fullWidth
							disabled={photoPending}
							onClick={() => setPhotoModalOpen(true)}
						>
							{image ? t.profilePhotoChange : t.profilePhotoAdd}
						</Button>
						{image ? (
							<Button
								variant='secondary'
								fullWidth
								disabled={photoPending}
								onClick={() => void deletePhoto()}
							>
								{t.profilePhotoDelete}
							</Button>
						) : null}
					</div>

					<GalleryCropModal
						open={photoModalOpen}
						pending={photoPending}
						remainingSlots={1}
						multiple={false}
						initialAspect='1:1'
						lockAspect
						title={t.profileCropTitle}
						selectHint={t.gallerySelectPhoto}
						addButtonLabel={image ? t.profilePhotoChange : t.profilePhotoAdd}
						onClose={() => setPhotoModalOpen(false)}
						onSave={saveProfilePhoto}
					/>
				</div>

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
								<FieldLabel as='label' htmlFor='client-profile-email' size='md'>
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
										variant='secondary'
										aria-label={t.profilePreferredLanguageRemove.replace(
											'{language}',
											label,
										)}
										onClick={() => toggleCommunicationLanguage(id)}
										className='gap-1.5 text-sm'
									>
										<span>{label}</span>
										<span
											aria-hidden
											className='text-[20px] leading-none text-accent'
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
										className='absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-surface-border bg-background py-1 shadow-md'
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

					<Button disabled={pending} onClick={() => void saveName()}>
						{pending ? t.authPleaseWait : t.profileSave}
					</Button>
				</div>
			</div>
		</SectionCard>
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

function CameraIcon() {
	return (
		<svg width='22' height='22' viewBox='0 0 24 24' fill='none' aria-hidden>
			<path
				d='M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.1-1.6A1.5 1.5 0 0 1 10 3.8h4a1.5 1.5 0 0 1 1.2.6L16.3 6h1.2A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9Z'
				stroke='currentColor'
				strokeWidth='1.8'
				strokeLinejoin='round'
			/>
			<circle cx='12' cy='13' r='3.2' stroke='currentColor' strokeWidth='1.8' />
		</svg>
	);
}
