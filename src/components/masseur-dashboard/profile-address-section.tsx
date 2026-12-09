'use client';

import { FormEvent } from 'react';
import PhoneInput, { type Country } from 'react-phone-number-input/max';
import flags from 'react-phone-number-input/flags';
import 'react-phone-number-input/style.css';
import type { Locale, Dictionary } from '@/lib/i18n';
import { phoneInputLabels } from '@/lib/phone-input-labels';
import type { CanonicalCity } from '@/lib/city';
import { CityAutocomplete } from '@/components/city-autocomplete';
import { DEFAULT_MASSEUR_TIME_ZONE } from '@/lib/booking-constants';
import {
	clampInternationalPhone,
	nationalPhoneInsert,
} from '@/lib/phone';
import { PHONE_COUNTRIES_ALLOWED } from '@/lib/phone-countries';
import { ADDRESS_MAX } from '@/lib/validation';
import {
	HOME_VISIT_MIN_HOURS_OPTIONS,
	type HomeVisitMinHours,
} from '@/lib/home-visit-rules';
import {
	MAX_ADDRESSES,
	SERVICE_PLACE_IDS,
	type ServicePlaceId,
} from '@/lib/service-places';

function placeLabel(t: Dictionary, place: ServicePlaceId) {
	switch (place) {
		case 'home_visit':
			return t.servicePlaceHomeVisit;
		case 'private_office':
			return t.servicePlacePrivateOffice;
		case 'clinic':
			return t.servicePlaceClinic;
		case 'sports_center':
			return t.servicePlaceSportsCenter;
	}
}

export type ProfileAddressSectionProps = {
	t: Dictionary;
	locale: Locale;
	phone: string | undefined;
	onPhoneChange: (value: string | undefined) => void;
	phoneCountry: Country;
	onPhoneCountryChange: (country: Country) => void;
	timezone: string;
	onTimezoneChange: (value: string) => void;
	showTimezoneMismatch: boolean;
	showAddressForm: boolean;
	hasSavedAddress: boolean;
	editingAddress: boolean;
	city: string;
	onCityChange: (value: string) => void;
	onSelectCity: (city: CanonicalCity | null) => void;
	servicePlaces: ServicePlaceId[];
	onToggleServicePlace: (id: ServicePlaceId) => void;
	homeVisitMinHours: HomeVisitMinHours;
	onHomeVisitMinHoursChange: (value: HomeVisitMinHours) => void;
	homeVisitTravelNoteEn: string;
	onHomeVisitTravelNoteEnChange: (value: string) => void;
	homeVisitTravelNoteUk: string;
	onHomeVisitTravelNoteUkChange: (value: string) => void;
	addresses: string[];
	onAddressChange: (index: number, value: string) => void;
	onAddAddress: () => void;
	onRemoveAddress: (index: number) => void;
	addressRequired: boolean;
	savedCity: string;
	savedAddresses: string[];
	addressPending: boolean;
	onSaveAddress: () => void;
	onCancelEditAddress: () => void;
	onStartEditAddress: () => void;
};

export function ProfileAddressSection({
	t,
	locale,
	phone,
	onPhoneChange,
	phoneCountry,
	onPhoneCountryChange,
	timezone,
	onTimezoneChange,
	showTimezoneMismatch,
	showAddressForm,
	hasSavedAddress,
	editingAddress,
	city,
	onCityChange,
	onSelectCity,
	servicePlaces,
	onToggleServicePlace,
	homeVisitMinHours,
	onHomeVisitMinHoursChange,
	homeVisitTravelNoteEn,
	onHomeVisitTravelNoteEnChange,
	homeVisitTravelNoteUk,
	onHomeVisitTravelNoteUkChange,
	addresses,
	onAddressChange,
	onAddAddress,
	onRemoveAddress,
	addressRequired,
	savedCity,
	savedAddresses,
	addressPending,
	onSaveAddress,
	onCancelEditAddress,
	onStartEditAddress,
}: ProfileAddressSectionProps) {
	const homeVisitSelected = servicePlaces.includes('home_visit');
	return (
		<section className='mt-10 rounded-2xl border border-surface-border bg-surface p-6 sm:p-8'>
			<div className='mb-6 text-left'>
				<h2 className='text-xl font-bold tracking-[-0.02em] text-foreground'>
					{t.profileAddressTitle}
				</h2>
			</div>

			<div className='mb-6 space-y-5'>
				<label className='block text-left'>
					<span className='mb-1.5 block text-sm text-muted'>{t.profilePhone}</span>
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
						onChange={value => onPhoneChange(clampInternationalPhone(value, phoneCountry))}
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
					<span className='mt-1.5 block text-xs text-muted'>{t.profilePhonePublicNotice}</span>
				</label>

				<label className='block text-left'>
					<span className='mb-1.5 block text-sm text-muted'>{t.profileTimezone}</span>
					<input
						type='text'
						value={timezone}
						onChange={event => onTimezoneChange(event.target.value)}
						placeholder={DEFAULT_MASSEUR_TIME_ZONE}
						className='h-11 w-full rounded-lg border border-surface-border bg-background/70 px-4 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]'
					/>
					{showTimezoneMismatch ? (
						<span className='mt-1.5 block text-xs text-muted'>
							{t.profileTimezoneDeviceMismatch.replaceAll('{profile}', timezone)}
						</span>
					) : null}
				</label>
			</div>

			<fieldset className='mb-6 text-left'>
				<legend className='mb-1.5 text-sm text-muted'>{t.profileServicePlaces}</legend>
				<p className='mb-3 text-xs text-muted'>{t.profileServicePlacesHint}</p>
				<div className='space-y-2'>
					{SERVICE_PLACE_IDS.map(id => (
						<label key={id} className='flex items-center gap-2 text-sm text-foreground'>
							<input
								type='checkbox'
								checked={servicePlaces.includes(id)}
								onChange={() => onToggleServicePlace(id)}
								className='size-4 accent-[var(--accent)]'
							/>
							{placeLabel(t, id)}
						</label>
					))}
				</div>
			</fieldset>

			{homeVisitSelected ? (
				<div className='mb-6 space-y-5 text-left'>
					<label className='block'>
						<span className='mb-1.5 block text-sm text-muted'>
							{t.profileHomeVisitMinHours}
						</span>
						<select
							value={homeVisitMinHours}
							onChange={event =>
								onHomeVisitMinHoursChange(
									Number(event.target.value) === 3 ? 3 : 2,
								)
							}
							className='h-11 w-full rounded-lg border border-surface-border bg-background/70 px-4 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]'
						>
							{HOME_VISIT_MIN_HOURS_OPTIONS.map(hours => (
								<option key={hours} value={hours}>
									{hours}
								</option>
							))}
						</select>
					</label>
					<label className='block'>
						<span className='mb-1.5 block text-sm text-muted'>
							{t.profileHomeVisitTravelNoteEn}
							<span className='text-accent' aria-hidden>
								{' '}
								*
							</span>
						</span>
						<textarea
							value={homeVisitTravelNoteEn}
							onChange={event => onHomeVisitTravelNoteEnChange(event.target.value)}
							rows={3}
							maxLength={200}
							placeholder={t.profileHomeVisitTravelNotePlaceholder}
							className='w-full rounded-lg border border-surface-border bg-background/70 px-4 py-3 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]'
						/>
					</label>
					<label className='block'>
						<span className='mb-1.5 block text-sm text-muted'>
							{t.profileHomeVisitTravelNoteUk}
							<span className='text-accent' aria-hidden>
								{' '}
								*
							</span>
						</span>
						<textarea
							value={homeVisitTravelNoteUk}
							onChange={event => onHomeVisitTravelNoteUkChange(event.target.value)}
							rows={3}
							maxLength={200}
							placeholder={t.profileHomeVisitTravelNotePlaceholder}
							className='w-full rounded-lg border border-surface-border bg-background/70 px-4 py-3 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]'
						/>
					</label>
				</div>
			) : null}

			{showAddressForm ? (
				<div className='space-y-5'>
					<div className='grid gap-5 sm:grid-cols-2'>
						<CityAutocomplete
							value={city}
							onChange={onCityChange}
							onSelectCity={onSelectCity}
							label={t.profileCity}
							placeholder={t.profileCityPlaceholder}
							lang={locale === 'en' ? 'en' : 'uk'}
							portal='masseur'
							required
						/>

						<div className='space-y-3 sm:col-span-2'>
							{(addresses.length > 0 ? addresses : ['']).map((line, index) => (
								<div key={index} className='text-left'>
									<span className='mb-1.5 block text-sm text-muted'>
										{t.profileAddress}
										{addressRequired && index === 0 ? (
											<span className='text-accent' aria-hidden>
												{' '}
												*
											</span>
										) : null}
									</span>
									<div className='flex items-center gap-2'>
										<input
											type='text'
											value={line}
											onChange={event => onAddressChange(index, event.target.value)}
											placeholder={t.profileAddressPlaceholder}
											maxLength={ADDRESS_MAX}
											aria-label={
												addresses.length > 1
													? `${t.profileAddress} ${index + 1}`
													: t.profileAddress
											}
											className='h-11 w-full rounded-lg border border-surface-border bg-background/70 px-4 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]'
										/>
										{addresses.length > 1 ? (
											<button
												type='button'
												onClick={() => onRemoveAddress(index)}
												className='h-11 shrink-0 rounded-lg border border-surface-border px-3 text-sm text-muted transition hover:border-accent hover:text-foreground'
											>
												{t.profileAddressRemove}
											</button>
										) : null}
									</div>
								</div>
							))}
							{addresses.length < MAX_ADDRESSES ? (
								<button
									type='button'
									onClick={onAddAddress}
									className='text-sm font-medium text-accent transition hover:opacity-80'
								>
									{t.profileAddressAdd}
								</button>
							) : null}
						</div>
					</div>

					<div className='flex flex-wrap items-center gap-3'>
						<button
							type='button'
							disabled={addressPending}
							onClick={onSaveAddress}
							className='h-11 rounded-lg bg-accent px-5 text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-60'
						>
							{addressPending ? t.authPleaseWait : t.profileAddressSave}
						</button>
						{hasSavedAddress && editingAddress ? (
							<button
								type='button'
								disabled={addressPending}
								onClick={onCancelEditAddress}
								className='h-11 rounded-lg border border-surface-border px-5 text-sm font-medium text-muted transition hover:border-accent hover:text-foreground disabled:opacity-60'
							>
								{t.profileAddressCancel}
							</button>
						) : null}
					</div>
				</div>
			) : (
				<div className='space-y-4 text-left'>
					<div>
						<p className='text-sm text-muted'>{t.profileCity}</p>
						<p className='mt-1 text-base text-foreground'>{savedCity}</p>
					</div>
					<div>
						<p className='text-sm text-muted'>{t.profileAddress}</p>
						{savedAddresses.length > 0 ? (
							<ul className='mt-1 space-y-1'>
								{savedAddresses.map((line, index) => (
									<li key={`${index}-${line}`} className='text-base text-foreground'>
										{line}
									</li>
								))}
							</ul>
						) : (
							<p className='mt-1 text-base text-foreground'>—</p>
						)}
					</div>
					<button
						type='button'
						onClick={onStartEditAddress}
						className='h-11 rounded-lg border border-surface-border px-5 text-sm font-medium text-foreground transition hover:border-accent hover:text-accent'
					>
						{t.profileAddressEdit}
					</button>
				</div>
			)}
		</section>
	);
}