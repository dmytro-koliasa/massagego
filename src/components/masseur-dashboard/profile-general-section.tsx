'use client';

import Image from 'next/image';
import type { Locale, Dictionary } from '@/lib/i18n';
import {
	getCustomMassageTypes,
	getMassageTypeLabel,
	MASSAGE_TYPE_IDS,
	CUSTOM_MASSAGE_TYPE_MAX_LENGTH,
	type MassageTypeValue,
} from '@/lib/massage-types';
import { GalleryCropModal } from '@/components/gallery-crop-modal';
import { PROFESSION_LABEL_IDS, type ProfessionLabelId } from '@/lib/profession-labels';
import { professionLabelText } from '@/components/profession-labels';
import { NAME_MAX, DESCRIPTION_MAX } from '@/lib/validation';
import { shouldSkipImageOptimization } from '@/lib/upload-url';
import { CompactLangTabs } from './compact-lang-tabs';
import { CameraIcon } from './camera-icon';

export type ProfileGeneralSectionProps = {
	t: Dictionary;
	locale: Locale;
	email: string;
	displayName: string;
	initials: string;
	image: string | null;
	photoPending: boolean;
	photoModalOpen: boolean;
	onPhotoModalOpenChange: (open: boolean) => void;
	onSaveProfilePhoto: (payload: {
		blob: Blob;
		width: number;
		height: number;
	}) => Promise<boolean>;
	onDeletePhoto: () => void;
	nameLocale: 'en' | 'uk';
	onNameLocaleChange: (locale: 'en' | 'uk') => void;
	nameEn: string;
	onNameEnChange: (value: string) => void;
	nameUk: string;
	onNameUkChange: (value: string) => void;
	descriptionLocale: 'en' | 'uk';
	onDescriptionLocaleChange: (locale: 'en' | 'uk') => void;
	descriptionEn: string;
	onDescriptionEnChange: (value: string) => void;
	descriptionUk: string;
	onDescriptionUkChange: (value: string) => void;
	yearsOfExperience: string;
	onYearsOfExperienceChange: (value: string) => void;
	acceptsChildren: boolean;
	onAcceptsChildrenChange: (value: boolean) => void;
	professionLabels: ProfessionLabelId[];
	onToggleProfession: (id: ProfessionLabelId) => void;
	massageTypes: MassageTypeValue[];
	onToggleMassageType: (id: MassageTypeValue) => void;
	customMassageType: string;
	onCustomMassageTypeChange: (value: string) => void;
	onAddCustomMassageType: () => void;
};

export function ProfileGeneralSection({
	t,
	locale,
	email,
	displayName,
	initials,
	image,
	photoPending,
	photoModalOpen,
	onPhotoModalOpenChange,
	onSaveProfilePhoto,
	onDeletePhoto,
	nameLocale,
	onNameLocaleChange,
	nameEn,
	onNameEnChange,
	nameUk,
	onNameUkChange,
	descriptionLocale,
	onDescriptionLocaleChange,
	descriptionEn,
	onDescriptionEnChange,
	descriptionUk,
	onDescriptionUkChange,
	yearsOfExperience,
	onYearsOfExperienceChange,
	acceptsChildren,
	onAcceptsChildrenChange,
	professionLabels,
	onToggleProfession,
	massageTypes,
	onToggleMassageType,
	customMassageType,
	onCustomMassageTypeChange,
	onAddCustomMassageType,
}: ProfileGeneralSectionProps) {
	return (
		<section className='mt-10 rounded-2xl border border-surface-border bg-surface p-6 sm:p-8'>
			<div className='mb-6 text-left'>
				<h2 className='text-xl font-bold tracking-[-0.02em] text-foreground'>
					{t.profileGeneralTitle}
				</h2>
			</div>

			<div className='grid gap-8 sm:grid-cols-[220px_1fr]'>
				<div className='mx-auto flex w-full max-w-[220px] flex-col gap-4 sm:mx-0'>
					<button
						type='button'
						disabled={photoPending}
						onClick={() => onPhotoModalOpenChange(true)}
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
								sizes='220px'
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
						<button
							type='button'
							disabled={photoPending}
							onClick={() => onPhotoModalOpenChange(true)}
							className='h-11 w-full rounded-lg bg-accent text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-60'
						>
							{image ? t.profilePhotoChange : t.profilePhotoAdd}
						</button>
						{image ? (
							<button
								type='button'
								disabled={photoPending}
								onClick={onDeletePhoto}
								className='h-11 w-full rounded-lg border border-surface-border text-sm font-medium text-muted transition hover:border-accent hover:text-foreground disabled:opacity-60'
							>
								{t.profilePhotoDelete}
							</button>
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
						onClose={() => onPhotoModalOpenChange(false)}
						onSave={onSaveProfilePhoto}
					/>
				</div>

				<div className='space-y-5'>
					<div className='text-left'>
						<span className='mb-1.5 block text-sm text-muted'>{t.profileName}</span>
						<CompactLangTabs
							ariaLabel={t.profileName}
							value={nameLocale}
							onChange={onNameLocaleChange}
							enLabel={t.english}
							ukLabel={t.ukrainian}
						/>
						<input
							type='text'
							value={nameLocale === 'en' ? nameEn : nameUk}
							onChange={event =>
								nameLocale === 'en'
									? onNameEnChange(event.target.value)
									: onNameUkChange(event.target.value)
							}
							placeholder={
								nameLocale === 'en'
									? t.profileNamePlaceholderEn
									: t.profileNamePlaceholderUk
							}
							maxLength={NAME_MAX}
							className='mt-2 h-11 w-full rounded-lg border border-surface-border bg-background/70 px-4 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]'
						/>
					</div>

					<div className='text-left'>
						<span className='mb-1.5 block text-sm text-muted'>{t.profileDescription}</span>
						<CompactLangTabs
							ariaLabel={t.profileDescription}
							value={descriptionLocale}
							onChange={onDescriptionLocaleChange}
							enLabel={t.english}
							ukLabel={t.ukrainian}
						/>
						<textarea
							value={descriptionLocale === 'en' ? descriptionEn : descriptionUk}
							onChange={event =>
								descriptionLocale === 'en'
									? onDescriptionEnChange(event.target.value)
									: onDescriptionUkChange(event.target.value)
							}
							rows={6}
							maxLength={DESCRIPTION_MAX}
							placeholder={
								descriptionLocale === 'en'
									? t.profileDescriptionPlaceholderEn
									: t.profileDescriptionPlaceholderUk
							}
							className='mt-2 w-full resize-y rounded-lg border border-surface-border bg-background/70 px-4 py-3 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]'
						/>
					</div>

					<div className='text-left'>
						<label htmlFor='years-of-experience' className='mb-1.5 block text-sm text-muted'>
							{t.profileYearsOfExperience}
						</label>
						<input
							id='years-of-experience'
							type='number'
							inputMode='numeric'
							min={0}
							max={60}
							step={1}
							value={yearsOfExperience}
							onChange={event => onYearsOfExperienceChange(event.target.value)}
							aria-describedby='years-of-experience-hint'
							className='h-11 w-full max-w-[8rem] rounded-lg border border-surface-border bg-background/70 px-4 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]'
						/>
						<p id='years-of-experience-hint' className='mt-1.5 text-xs text-muted'>
							{t.profileYearsOfExperienceHint}
						</p>
					</div>

					<div className='text-left'>
						<label className='flex items-center gap-3 text-sm text-foreground'>
							<input
								type='checkbox'
								checked={acceptsChildren}
								onChange={event => onAcceptsChildrenChange(event.target.checked)}
								className='h-4 w-4 accent-[var(--accent)]'
							/>
							{t.profileAcceptsChildren}
						</label>
						<p className='mt-1.5 text-xs text-muted'>{t.profileAcceptsChildrenHint}</p>
					</div>

					<fieldset className='text-left'>
						<legend className='mb-1.5 text-sm text-muted'>{t.profileProfessions}</legend>
						<p className='mb-3 text-xs text-muted'>{t.profileProfessionsHint}</p>
						<div className='space-y-2'>
							{PROFESSION_LABEL_IDS.map(id => (
								<label key={id} className='flex items-center gap-2 text-sm text-foreground'>
									<input
										type='checkbox'
										checked={professionLabels.includes(id)}
										onChange={() => onToggleProfession(id)}
										className='size-4 accent-[var(--accent)]'
									/>
									{professionLabelText(t, id)}
								</label>
							))}
						</div>
					</fieldset>

					<div className='text-left'>
						<h3 className='mb-1 text-xl font-bold tracking-[-0.02em] text-foreground'>
							{t.profileMassageTypes}
						</h3>
						<p className='mb-3 text-sm text-muted'>{t.profileMassageTypesSupport}</p>

						<div className='flex flex-wrap gap-2'>
							{MASSAGE_TYPE_IDS.map(id => {
								const selected = massageTypes.includes(id);
								return (
									<button
										key={id}
										type='button'
										aria-pressed={selected}
										onClick={() => onToggleMassageType(id)}
										className={`rounded-lg px-3 py-1.5 text-center text-xs font-medium transition ${
											selected
												? 'bg-accent text-accent-foreground'
												: 'border border-surface-border bg-background/70 text-foreground hover:border-accent hover:text-accent'
										}`}
									>
										{getMassageTypeLabel(id, locale)}
									</button>
								);
							})}
							{getCustomMassageTypes(massageTypes).map(id => (
								<button
									key={id}
									type='button'
									aria-pressed
									onClick={() => onToggleMassageType(id)}
									className='rounded-lg bg-accent px-3 py-1.5 text-center text-xs font-medium text-accent-foreground transition hover:opacity-90'
								>
									{getMassageTypeLabel(id, locale)}
								</button>
							))}
						</div>

						<div className='mt-3 flex flex-wrap gap-2'>
							<input
								type='text'
								value={customMassageType}
								maxLength={CUSTOM_MASSAGE_TYPE_MAX_LENGTH}
								placeholder={t.profileMassageTypeCustomPlaceholder}
								onChange={event => onCustomMassageTypeChange(event.target.value)}
								onKeyDown={event => {
									if (event.key === 'Enter') {
										event.preventDefault();
										onAddCustomMassageType();
									}
								}}
								className='h-11 min-w-[12rem] flex-1 rounded-lg border border-surface-border bg-background/70 px-4 text-sm text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]'
							/>
							<button
								type='button'
								onClick={onAddCustomMassageType}
								className='h-11 rounded-lg border border-surface-border px-4 text-sm font-medium text-foreground transition hover:border-accent hover:text-accent'
							>
								{t.profileMassageTypeCustomAdd}
							</button>
						</div>
					</div>

					<p className='text-sm text-muted'>{email}</p>
				</div>
			</div>
		</section>
	);
}