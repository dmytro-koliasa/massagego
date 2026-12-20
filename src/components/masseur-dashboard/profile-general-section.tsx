'use client';

import type { CommunicationLanguageValue } from '@/lib/communication-languages';
import { CommunicationLanguagesField } from '@/components/communication-languages-field';
import { FormEvent } from 'react';
import PhoneInput, { type Country } from 'react-phone-number-input/max';
import flags from 'react-phone-number-input/flags';
import 'react-phone-number-input/style.css';
import type { Dictionary, Locale } from '@/lib/i18n';
import { phoneInputLabels } from '@/lib/phone-input-labels';
import { Checkbox } from '@/components/form/checkbox';
import { FieldLabel } from '@/components/form/field-label';
import { Input } from '@/components/form/input';
import { Textarea } from '@/components/form/textarea';
import { ProfilePhotoEditor } from '@/components/profile-photo-editor';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import { TimezoneCitySearch } from '@/components/timezone-city-search';
import {
	clampInternationalPhone,
	nationalPhoneInsert,
} from '@/lib/phone';
import { PHONE_COUNTRIES_ALLOWED } from '@/lib/phone-countries';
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
	communicationLanguages: CommunicationLanguageValue[];
	setCommunicationLanguages: (languages: CommunicationLanguageValue[]) => void;
	phone: string | undefined;
	onPhoneChange: (value: string | undefined) => void;
	phoneCountry: Country;
	onPhoneCountryChange: (country: Country) => void;
	timezone: string;
	onTimezoneChange: (value: string) => void;
	showTimezoneMismatch: boolean;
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
	communicationLanguages,
	setCommunicationLanguages,
	phone,
	onPhoneChange,
	phoneCountry,
	onPhoneCountryChange,
	timezone,
	onTimezoneChange,
	showTimezoneMismatch,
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

						<div className='grid gap-x-2 gap-y-5 sm:col-span-2 sm:grid-cols-[2fr_1fr]'>
							<div id='profile-phone' className='scroll-mt-24 text-left'>
								<FieldLabel size='md'>{t.profilePhone}</FieldLabel>
								<PhoneInput
									international
									countryCallingCodeEditable={false}
									defaultCountry='UA'
									countries={[...PHONE_COUNTRIES_ALLOWED]}
									addInternationalOption={false}
									flags={flags}
									labels={phoneInputLabels(locale, t.authPhoneCountry)}
									limitMaxLength
									value={phone}
									onChange={value =>
										onPhoneChange(clampInternationalPhone(value, phoneCountry))
									}
									onCountryChange={country => {
										if (!country) return;
										onPhoneCountryChange(country);
										onPhoneChange(clampInternationalPhone(phone, country));
									}}
									className='PhoneInputField'
									numberInputProps={{
										'aria-label': t.profilePhone,
										name: 'tel',
										autoComplete: 'tel',
										required: true,
										className:
											'PhoneInputInput h-11 w-full rounded-lg border-0 bg-transparent pr-3 pl-1.5 text-foreground outline-none',
										onBeforeInput: (event: FormEvent<HTMLInputElement>) => {
											const inserted = (event.nativeEvent as InputEvent).data ?? '';
											const input = event.currentTarget;
											const start = input.selectionStart ?? input.value.length;
											const end = input.selectionEnd ?? input.value.length;
											const next = nationalPhoneInsert(
												input.value,
												start,
												end,
												inserted,
												phoneCountry,
											);
											if (!next.exceeds) return;
											event.preventDefault();
											onPhoneChange(next.value);
										},
									}}
								/>
								<span className='mt-1.5 block text-sm text-muted'>
									{t.profilePhonePublicNotice}
								</span>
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
								/>
								<p id='years-of-experience-hint' className='mt-1.5 text-sm text-muted'>
									{t.profileYearsOfExperienceHint}
								</p>
							</div>
						</div>

						<div className='text-left sm:col-span-2'>
							<TimezoneCitySearch
								value={timezone}
								onChange={onTimezoneChange}
								label={t.profileTimezone}
								lang={locale}
								portal='masseur'
							/>
							{showTimezoneMismatch ? (
								<span className='mt-1.5 block text-sm text-muted'>
									{t.profileTimezoneDeviceMismatch.replaceAll('{profile}', timezone)}
								</span>
							) : null}
						</div>
					</div>

					<CommunicationLanguagesField
						communicationLanguages={communicationLanguages}
						setCommunicationLanguages={setCommunicationLanguages}
						support={t.masseurPreferredLanguageSupport}
					/>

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
						<label className='flex items-center gap-3 text-sm text-foreground'>
							<Checkbox
								checked={acceptsChildren}
								onChange={event => onAcceptsChildrenChange(event.target.checked)}
							/>
							{t.profileAcceptsChildren}
						</label>
						<p className='mt-1.5 text-sm text-muted'>{t.profileAcceptsChildrenHint}</p>
					</div>
				</div>
			</div>
		</SectionCard>
	);
}
