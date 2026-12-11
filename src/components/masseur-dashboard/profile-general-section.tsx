'use client';

import type { Locale, Dictionary } from '@/lib/i18n';
import {
	getCustomMassageTypes,
	getMassageTypeLabel,
	MASSAGE_TYPE_IDS,
	CUSTOM_MASSAGE_TYPE_MAX_LENGTH,
	type MassageTypeValue,
} from '@/lib/massage-types';
import { Button } from '@/components/form/button';
import { Checkbox } from '@/components/form/checkbox';
import { FieldLabel } from '@/components/form/field-label';
import { Input } from '@/components/form/input';
import { Textarea } from '@/components/form/textarea';
import { ProfilePhotoEditor } from '@/components/profile-photo-editor';
import { PROFESSION_LABEL_IDS, type ProfessionLabelId } from '@/lib/profession-labels';
import { professionLabelText } from '@/components/profession-labels';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import { NAME_MAX, DESCRIPTION_MAX } from '@/lib/validation';
import { CompactLangTabs } from './compact-lang-tabs';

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
	name: string;
	onNameChange: (value: string) => void;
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
	name,
	onNameChange,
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
		<SectionCard className='mt-10'>
			<div className='mb-6 text-left'>
				<SectionTitle>{t.profileGeneralTitle}</SectionTitle>
			</div>

			<div className='grid gap-8 sm:grid-cols-[220px_1fr]'>
				<ProfilePhotoEditor
					t={t}
					image={image}
					displayName={displayName}
					initials={initials}
					pending={photoPending}
					modalOpen={photoModalOpen}
					onModalOpenChange={onPhotoModalOpenChange}
					onSave={onSaveProfilePhoto}
					onDelete={onDeletePhoto}
				/>

				<div className='space-y-5'>
					<div className='grid gap-x-2 gap-y-5 sm:grid-cols-2'>
						<div className='text-left'>
							<FieldLabel size='md' as='label' htmlFor='profile-name'>
								{t.profileName}
							</FieldLabel>
							<Input
								id='profile-name'
								type='text'
								autoComplete='name'
								value={name}
								onChange={event => onNameChange(event.target.value)}
								placeholder={t.profileNamePlaceholder}
								maxLength={NAME_MAX}
								fullWidth
							/>
						</div>

						<div className='text-left'>
							<FieldLabel size='md' as='label' htmlFor='profile-email'>
								{t.authEmail}
							</FieldLabel>
							<Input
								id='profile-email'
								type='email'
								value={email}
								readOnly
								tabIndex={-1}
								onFocus={event => event.currentTarget.blur()}
								fullWidth
								className='cursor-default focus:border-surface-border focus:ring-0'
							/>
						</div>
					</div>

					<div className='text-left'>
						<FieldLabel size='md'>{t.profileDescription}</FieldLabel>
						<CompactLangTabs
							ariaLabel={t.profileDescription}
							value={descriptionLocale}
							onChange={onDescriptionLocaleChange}
							enLabel={t.english}
							ukLabel={t.ukrainian}
						/>
						<Textarea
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
							fullWidth
							className='mt-2 resize-y'
						/>
					</div>

					<div className='text-left'>
						<FieldLabel size='md' as='label' htmlFor='years-of-experience'>
							{t.profileYearsOfExperience}
						</FieldLabel>
						<Input
							id='years-of-experience'
							type='number'
							inputMode='numeric'
							min={0}
							max={60}
							step={1}
							value={yearsOfExperience}
							onChange={event => onYearsOfExperienceChange(event.target.value)}
							aria-describedby='years-of-experience-hint'
							fullWidth
							className='max-w-[8rem]'
						/>
						<p id='years-of-experience-hint' className='mt-1.5 text-sm text-muted'>
							{t.profileYearsOfExperienceHint}
						</p>
					</div>

					<div className='text-left'>
						<label className='flex items-center gap-3 text-sm text-foreground'>
							<Checkbox
								checked={acceptsChildren}
								onChange={event => onAcceptsChildrenChange(event.target.checked)}
							/>
							{t.profileAcceptsChildren}
						</label>
						<p className='mt-1.5 text-sm text-muted'>{t.profileAcceptsChildrenHint}</p>
					</div>

					<fieldset className='text-left'>
						<FieldLabel size='md' as='legend'>{t.profileProfessions}</FieldLabel>
						<p className='mb-3 text-sm text-muted'>{t.profileProfessionsHint}</p>
						<div className='space-y-2'>
							{PROFESSION_LABEL_IDS.map(id => (
								<label key={id} className='flex items-center gap-2 text-sm text-foreground'>
									<Checkbox
										checked={professionLabels.includes(id)}
										onChange={() => onToggleProfession(id)}
									/>
									{professionLabelText(t, id)}
								</label>
							))}
						</div>
					</fieldset>

					<div className='text-left'>
						<SectionTitle as='h3' className='mb-1'>
							{t.profileMassageTypes}
						</SectionTitle>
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

						<div className='mt-3 flex items-center'>
							<Input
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
								fullWidth
								className='min-w-0 flex-1 rounded-l-[var(--radius-control)] rounded-r-none border-r-0'
							/>
							<Button className='rounded-l-none' onClick={onAddCustomMassageType}>
								{t.profileMassageTypeCustomAdd}
							</Button>
						</div>
					</div>
				</div>
			</div>
		</SectionCard>
	);
}